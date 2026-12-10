"""PPO rollouts and clipped policy/value optimization using a trained reward model.

This is a small offline episodic PPO trainer for research-sized causal models.
It is not a production RLHF stack: reward quality and prompt safety depend on
human-reviewed, licensed datasets and independent evaluation.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import random
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

from alignment import clipped_value_loss, ppo_policy_loss
from core import load_checkpoint, load_tokenizer
from reward_model import PreferenceRewardModel
from datasets.validate_manifest import verify_training_corpus
from train import _read_verified_corpus_snapshot


def parse_prompts(raw: bytes, max_prompts: int = 100_000) -> list[str]:
    """Parse prompt rows from the exact byte snapshot approved by the manifest."""
    try:
        decoded = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("prompt dataset must be UTF-8") from exc
    prompts, seen = [], set()
    for line_no, line in enumerate(decoded.splitlines(), 1):
        if not line.strip():
            continue
        if len(prompts) >= max_prompts:
            raise ValueError("prompt dataset exceeds configured limit")
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid prompt JSON on line {line_no}") from exc
        if not isinstance(item, dict) or set(item) != {"id", "prompt"}:
            raise ValueError(f"prompt line {line_no} must contain exactly id and prompt")
        if any(not isinstance(item[k], str) or not item[k].strip() for k in item):
            raise ValueError(f"prompt line {line_no} contains empty fields")
        if item["id"] in seen or len(item["prompt"]) > 4000:
            raise ValueError(f"duplicate prompt id or prompt too long on line {line_no}")
        seen.add(item["id"])
        prompts.append(item["prompt"])
    if len(prompts) < 2:
        raise ValueError("at least two reviewed prompts are required for PPO")
    return prompts


def load_prompts(path: Path, max_prompts: int = 100_000) -> list[str]:
    """Compatibility wrapper; governed training should parse verified bytes."""
    return parse_prompts(path.read_bytes(), max_prompts=max_prompts)


def token_logps(model, sequence: list[int], prompt_length: int, device):
    if len(sequence) < prompt_length + 1:
        raise ValueError("rollout contains no generated response tokens")
    ids = torch.tensor([sequence[:-1]], dtype=torch.long, device=device)
    targets = torch.tensor(sequence[1:], dtype=torch.long, device=device)
    logits, _ = model(ids)
    log_probs = F.log_softmax(logits[0], dim=-1)
    positions = torch.arange(targets.numel(), device=device)
    mask = positions >= prompt_length - 1
    return log_probs[positions[mask], targets[mask]]


def value_prediction(policy, value_head, prompt_ids, device):
    ids = torch.tensor([prompt_ids], dtype=torch.long, device=device)
    hidden = policy.hidden_states(ids).mean(dim=1)
    return value_head(hidden).squeeze(-1)


def train_ppo(args) -> Path:
    policy_path = Path(args.checkpoint)
    reward_path = Path(args.reward_checkpoint)
    prompt_path = Path(args.prompt_file)
    record = verify_training_corpus(Path(args.manifest), args.dataset_id, prompt_path)
    max_dataset_mb = getattr(args, "max_dataset_mb", 64)
    if max_dataset_mb < 1:
        raise ValueError("max_dataset_mb must be positive")
    raw = _read_verified_corpus_snapshot(
        prompt_path, record["sha256"], max_dataset_mb * 1024 * 1024, "PPO prompt dataset"
    )
    prompt_hash = hashlib.sha256(raw).hexdigest()
    prompts = parse_prompts(raw, args.max_prompts)
    if min(args.steps, args.batch_size, args.ppo_epochs, args.max_new_tokens) < 1:
        raise ValueError("steps, batch size, PPO epochs and max_new_tokens must be positive")
    if not math.isfinite(args.learning_rate) or args.learning_rate <= 0 or not math.isfinite(args.clip_epsilon) or not 0 < args.clip_epsilon < 1 or not math.isfinite(args.temperature) or args.temperature <= 0 or args.top_k < 1 or args.max_prompts < 2 or not math.isfinite(args.value_coefficient) or args.value_coefficient < 0 or args.seed < 0:
        raise ValueError("learning rate, clip epsilon, temperature, top_k, prompt limit, value coefficient or seed is invalid")

    policy, policy_meta = load_checkpoint(policy_path, map_location="cpu")
    if args.max_new_tokens > policy.config.block_size:
        raise ValueError("max_new_tokens cannot exceed the model context window")
    reward_checkpoint_bytes = reward_path.read_bytes()
    reward_checkpoint_sha256 = hashlib.sha256(reward_checkpoint_bytes).hexdigest()
    reward_payload = torch.load(io.BytesIO(reward_checkpoint_bytes), map_location="cpu", weights_only=True)
    if not isinstance(reward_payload, dict) or reward_payload.get("format") != "quantum-reward-model-v1":
        raise ValueError("unsupported reward-model checkpoint")
    if reward_payload.get("base_config") != policy.config_dict():
        raise ValueError("reward model architecture does not match policy")
    policy_checkpoint_sha256 = hashlib.sha256(policy_path.read_bytes()).hexdigest()
    if reward_payload.get("base_checkpoint_sha256") != policy_checkpoint_sha256:
        raise ValueError("reward model was trained from a different policy checkpoint")
    if reward_payload.get("tokenizer") != policy_meta.get("tokenizer", "utf8-byte-v1") or reward_payload.get("tokenizer_config") != policy_meta.get("tokenizer_config"):
        raise ValueError("reward model tokenizer does not match policy tokenizer")

    reward_base, _ = load_checkpoint(policy_path, map_location="cpu")
    reward_model = PreferenceRewardModel(reward_base)
    reward_model.load_state_dict(reward_payload["reward_state_dict"], strict=True)
    reward_model.eval()
    for parameter in reward_model.parameters():
        parameter.requires_grad_(False)

    tokenizer = load_tokenizer(policy_meta)
    device = torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")
    policy.to(device)
    reward_model.to(device)
    value_head = nn.Linear(policy.config.n_embd, 1).to(device)
    optimizer = torch.optim.AdamW(list(policy.parameters()) + list(value_head.parameters()), lr=args.learning_rate)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    rng = random.Random(args.seed)
    best_reward = -math.inf
    best_policy = None
    best_value_head = None

    for step in range(1, args.steps + 1):
        policy.eval()
        rollouts = []
        for _ in range(args.batch_size):
            prompt = prompts[rng.randrange(len(prompts))]
            prompt_ids = tokenizer.encode(prompt)
            prompt_ids = prompt_ids[-max(1, policy.config.block_size - args.max_new_tokens):]
            prompt_tensor = torch.tensor([prompt_ids], dtype=torch.long, device=device)
            with torch.no_grad():
                generated = policy.generate(prompt_tensor, args.max_new_tokens, temperature=args.temperature, top_k=args.top_k)
                sequence = generated[0].tolist()
                old_logps = token_logps(policy, sequence, len(prompt_ids), device).detach()
                old_value = value_prediction(policy, value_head, prompt_ids, device).detach()
                reward_input = torch.tensor([sequence[-policy.config.block_size:]], dtype=torch.long, device=device)
                reward_mask = torch.ones_like(reward_input, dtype=torch.bool)
                reward = float(reward_model(reward_input, reward_mask).item())
            if not math.isfinite(reward) or not torch.isfinite(old_logps).all().item() or not torch.isfinite(old_value).all().item():
                raise ValueError("rollout produced a non-finite reward or log probability")
            rollouts.append({"sequence": sequence, "prompt_ids": prompt_ids, "old_logps": old_logps, "old_value": old_value, "reward": reward})

        rewards = torch.tensor([r["reward"] for r in rollouts], dtype=torch.float32, device=device)
        old_values = torch.stack([r["old_value"].reshape(()) for r in rollouts])
        advantages = rewards - old_values
        if advantages.numel() > 1:
            advantages = (advantages - advantages.mean()) / advantages.std(unbiased=False).clamp_min(1e-6)

        policy.eval()  # Keep rollout and updated-policy log probabilities on the same dropout-free path.
        for _ in range(args.ppo_epochs):
            new_logps_all, old_logps_all, adv_all = [], [], []
            new_values, old_values_batch, returns = [], [], []
            for index, rollout in enumerate(rollouts):
                new_logps = token_logps(policy, rollout["sequence"], len(rollout["prompt_ids"]), device)
                old_logps = rollout["old_logps"]
                if new_logps.shape != old_logps.shape:
                    raise ValueError("PPO rollout token alignment changed between old and new policy")
                # Bound extreme log-ratios for numerical stability without detaching gradients.
                new_logps = old_logps + torch.clamp(new_logps - old_logps, -20.0, 20.0)
                new_logps_all.append(new_logps)
                old_logps_all.append(old_logps)
                adv_all.append(advantages[index].expand_as(new_logps))
                new_values.append(value_prediction(policy, value_head, rollout["prompt_ids"], device).reshape(()))
                old_values_batch.append(rollout["old_value"].reshape(()))
                returns.append(rewards[index])
            policy_loss, _ = ppo_policy_loss(torch.cat(new_logps_all), torch.cat(old_logps_all), torch.cat(adv_all), clip_epsilon=args.clip_epsilon)
            value_loss = clipped_value_loss(torch.stack(new_values), torch.stack(old_values_batch), torch.stack(returns), clip_epsilon=args.clip_epsilon)
            total_loss = policy_loss + args.value_coefficient * value_loss
            optimizer.zero_grad(set_to_none=True)
            total_loss.backward()
            torch.nn.utils.clip_grad_norm_(list(policy.parameters()) + list(value_head.parameters()), 1.0)
            optimizer.step()

        mean_reward = float(rewards.mean().item())
        print(f"step={step} mean_reward={mean_reward:.5f} policy_loss={policy_loss.item():.5f} value_loss={value_loss.item():.5f}")
        if math.isfinite(mean_reward) and mean_reward > best_reward:
            best_reward = mean_reward
            best_policy = {k: v.detach().cpu().clone() for k, v in policy.state_dict().items()}
            best_value_head = {k: v.detach().cpu().clone() for k, v in value_head.state_dict().items()}

    if best_policy is None or best_value_head is None:
        raise RuntimeError("PPO training produced no finite checkpoint")
    payload = torch.load(policy_path, map_location="cpu", weights_only=True)
    payload["state_dict"] = best_policy
    payload["ppo_value_head_state_dict"] = best_value_head
    prior_alignment = policy_meta.get("alignment")
    if prior_alignment is not None and not isinstance(prior_alignment, dict):
        raise ValueError("input policy alignment provenance is malformed")
    for field in ("dataset", "validation_dataset"):
        artifact = reward_payload.get(field)
        if (
            not isinstance(artifact, dict)
            or not isinstance(artifact.get("id"), str) or not artifact["id"]
            or not isinstance(artifact.get("sha256"), str)
            or len(artifact["sha256"]) != 64
            or any(char not in "0123456789abcdef" for char in artifact["sha256"])
        ):
            raise ValueError(f"reward checkpoint is missing valid {field} provenance")
    payload["alignment"] = {
        "method": "PPO",
        "parent_alignment": prior_alignment,
        "reward_model_training_dataset": reward_payload["dataset"],
        "reward_model_validation_dataset": reward_payload["validation_dataset"],
        "reward_checkpoint_sha256": reward_checkpoint_sha256,
        "prompt_dataset": {"id": record["id"], "sha256": prompt_hash, "usage": record["usage"], "split": record["split"], "license_id": record["license_id"], "source_url": record["source_url"]},
        "steps": args.steps, "ppo_epochs": args.ppo_epochs, "clip_epsilon": args.clip_epsilon,
        "best_mean_rollout_reward": best_reward, "seed": args.seed,
        "rollout_mode": "sampled episodic response; scalar reward and prompt-value baseline",
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    torch.save(payload, temporary)
    temporary.replace(output)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--reward-checkpoint", required=True)
    parser.add_argument("--prompt-file", required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--manifest", default=str(Path(__file__).with_name("datasets") / "manifest.json"))
    parser.add_argument("--output", default="quantum-ppo.pt")
    parser.add_argument("--steps", type=int, default=100)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--ppo-epochs", type=int, default=4)
    parser.add_argument("--max-new-tokens", type=int, default=16)
    parser.add_argument("--learning-rate", type=float, default=1e-6)
    parser.add_argument("--clip-epsilon", type=float, default=0.2)
    parser.add_argument("--value-coefficient", type=float, default=0.5)
    parser.add_argument("--temperature", type=float, default=1.0)
    parser.add_argument("--top-k", type=int, default=40)
    parser.add_argument("--max-prompts", type=int, default=100000)
    parser.add_argument("--max-dataset-mb", type=int, default=64)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cpu", action="store_true")
    args = parser.parse_args()
    print(train_ppo(args))


if __name__ == "__main__":
    main()
