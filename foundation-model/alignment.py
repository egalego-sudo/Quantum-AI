"""Numerically guarded DPO and PPO objective primitives for alignment research.

These loss functions are not a complete RLHF trainer. They require an
independently validated preference/reward dataset and rollout pipeline.
"""
from __future__ import annotations

import torch
from torch.nn import functional as F


def _check_vector(name: str, value: torch.Tensor) -> None:
    if not isinstance(value, torch.Tensor) or value.ndim != 1 or value.numel() == 0:
        raise ValueError(f"{name} must be a non-empty rank-1 tensor")
    if not torch.is_floating_point(value) or not torch.isfinite(value).all().item():
        raise ValueError(f"{name} must contain finite floating-point values")


def dpo_loss(
    policy_chosen_logps: torch.Tensor,
    policy_rejected_logps: torch.Tensor,
    reference_chosen_logps: torch.Tensor,
    reference_rejected_logps: torch.Tensor,
    *,
    beta: float = 0.1,
) -> tuple[torch.Tensor, dict[str, torch.Tensor]]:
    """Compute the sigmoid DPO objective from sequence-level log probabilities."""
    values = {
        "policy_chosen_logps": policy_chosen_logps,
        "policy_rejected_logps": policy_rejected_logps,
        "reference_chosen_logps": reference_chosen_logps,
        "reference_rejected_logps": reference_rejected_logps,
    }
    for name, value in values.items():
        _check_vector(name, value)
    shape = policy_chosen_logps.shape
    if any(value.shape != shape for value in values.values()):
        raise ValueError("all DPO log-probability vectors must have the same shape")
    if isinstance(beta, bool) or not isinstance(beta, (int, float)) or not 0.0 < float(beta) < 10.0:
        raise ValueError("beta must be a finite positive scalar below 10")
    if not torch.isfinite(torch.tensor(float(beta))).item():
        raise ValueError("beta must be finite")

    policy_margin = policy_chosen_logps - policy_rejected_logps
    reference_margin = reference_chosen_logps - reference_rejected_logps
    logits = float(beta) * (policy_margin - reference_margin)
    losses = -F.logsigmoid(logits)
    metrics = {
        "preference_accuracy": (logits > 0).float().mean().detach(),
        "mean_margin": logits.mean().detach(),
        "mean_loss": losses.mean().detach(),
    }
    return losses.mean(), metrics


def ppo_policy_loss(
    new_logps: torch.Tensor,
    old_logps: torch.Tensor,
    advantages: torch.Tensor,
    *,
    clip_epsilon: float = 0.2,
) -> tuple[torch.Tensor, dict[str, torch.Tensor]]:
    """Clipped PPO policy objective over already-computed action log probabilities."""
    for name, value in (("new_logps", new_logps), ("old_logps", old_logps), ("advantages", advantages)):
        _check_vector(name, value)
    if new_logps.shape != old_logps.shape or new_logps.shape != advantages.shape:
        raise ValueError("PPO log probabilities and advantages must have identical shapes")
    if isinstance(clip_epsilon, bool) or not isinstance(clip_epsilon, (int, float)):
        raise ValueError("clip_epsilon must be a finite scalar in (0, 1)")
    if not torch.isfinite(torch.tensor(float(clip_epsilon))).item() or not 0.0 < clip_epsilon < 1.0:
        raise ValueError("clip_epsilon must be a finite scalar in (0, 1)")

    ratio = torch.exp(new_logps - old_logps)
    unclipped = ratio * advantages
    clipped = torch.clamp(ratio, 1.0 - clip_epsilon, 1.0 + clip_epsilon) * advantages
    loss = -torch.minimum(unclipped, clipped).mean()
    metrics = {
        "approx_kl": (old_logps - new_logps).mean().detach(),
        "clip_fraction": ((ratio - 1.0).abs() > clip_epsilon).float().mean().detach(),
        "mean_ratio": ratio.mean().detach(),
    }
    return loss, metrics


def clipped_value_loss(
    new_values: torch.Tensor,
    old_values: torch.Tensor,
    returns: torch.Tensor,
    *,
    clip_epsilon: float = 0.2,
) -> torch.Tensor:
    """PPO clipped critic loss over already-computed value predictions."""
    for name, value in (("new_values", new_values), ("old_values", old_values), ("returns", returns)):
        _check_vector(name, value)
    if new_values.shape != old_values.shape or new_values.shape != returns.shape:
        raise ValueError("PPO values and returns must have identical shapes")
    if isinstance(clip_epsilon, bool) or not isinstance(clip_epsilon, (int, float)):
        raise ValueError("clip_epsilon must be a finite scalar in (0, 1)")
    if not torch.isfinite(torch.tensor(float(clip_epsilon))).item() or not 0.0 < clip_epsilon < 1.0:
        raise ValueError("clip_epsilon must be a finite scalar in (0, 1)")
    clipped_values = old_values + torch.clamp(
        new_values - old_values, -clip_epsilon, clip_epsilon
    )
    return 0.5 * torch.maximum(
        (new_values - returns).square(),
        (clipped_values - returns).square(),
    ).mean()
