"""Tiny synthetic-only training smoke test; never uses the production corpus manifest.

This is an engineering dry-run, not a QUANTUM AI pretrained model or real corpus run.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import tempfile
from pathlib import Path

import torch

from core import ByteTokenizer, ModelConfig, QuantumGPT, load_checkpoint


SYNTHETIC_TEXT = (
    "QUANTUM AI synthetic training fixture. "
    "नमस्ते दुनिया। यह केवल पाइपलाइन परीक्षण के लिए कृत्रिम पाठ है। "
    "Reasoning requires evidence, units, and careful validation. "
    "गणना में इकाइयों और प्रमाणों की जाँच आवश्यक है। "
) * 48


def run_smoke_training(steps: int = 3, seed: int = 20261208) -> dict[str, object]:
    if steps < 1 or steps > 20:
        raise ValueError("smoke steps must be between 1 and 20")
    torch.manual_seed(seed)
    tokenizer = ByteTokenizer()
    tokens = torch.tensor(tokenizer.encode(SYNTHETIC_TEXT), dtype=torch.long)
    split_at = int(tokens.numel() * 0.9)
    train_data, val_data = tokens[:split_at], tokens[split_at:]
    config = ModelConfig(vocab_size=tokenizer.vocab_size, block_size=16,
                         n_embd=16, n_head=2, n_layer=1, dropout=0.0)
    model = QuantumGPT(config)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    initial = model.token_embedding.weight.detach().clone()
    losses: list[float] = []

    for _ in range(steps):
        start = int(torch.randint(0, train_data.numel() - config.block_size - 1, (1,)).item())
        x = train_data[start:start + config.block_size].unsqueeze(0)
        y = train_data[start + 1:start + config.block_size + 1].unsqueeze(0)
        model.train()
        _, loss = model(x, y)
        if not torch.isfinite(loss):
            raise RuntimeError("synthetic training produced a non-finite loss")
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        losses.append(float(loss.detach().item()))

    if torch.equal(initial, model.token_embedding.weight.detach()):
        raise RuntimeError("synthetic training did not update model weights")
    with torch.no_grad():
        model.eval()
        vx = val_data[:config.block_size].unsqueeze(0)
        vy = val_data[1:config.block_size + 1].unsqueeze(0)
        _, val_loss = model(vx, vy)
    if not torch.isfinite(val_loss):
        raise RuntimeError("synthetic validation produced a non-finite loss")

    corpus_hash = hashlib.sha256(SYNTHETIC_TEXT.encode("utf-8")).hexdigest()
    payload = {
        "format": "quantum-gpt-research-v1",
        "tokenizer": "utf8-byte-v1",
        "tokenizer_config": None,
        "config": model.config_dict(),
        "state_dict": {key: value.detach().cpu().clone()
                       for key, value in model.state_dict().items()},
        "seed": seed,
        "global_step": steps,
        "best_step": steps,
        "best_validation_loss": float(val_loss.item()),
        "dataset": {
            "id": "synthetic-smoke-fixture",
            "sha256": corpus_hash,
            "source": "project-authored synthetic fixture",
            "usage": "not_permitted",
            "review_status": "not_a_real_dataset",
        },
        "training": {
            "steps": steps,
            "batch_size": 1,
            "block_size": config.block_size,
            "device_type": "cpu",
            "purpose": "engineering-smoke-test-only",
        },
    }
    with tempfile.TemporaryDirectory(prefix="quantum-ai-smoke-") as directory:
        checkpoint_path = Path(directory) / "synthetic-smoke.pt"
        torch.save(payload, checkpoint_path)
        restored, metadata = load_checkpoint(checkpoint_path, map_location="cpu")
        if restored.config_dict() != model.config_dict():
            raise RuntimeError("checkpoint config round-trip mismatch")
        if metadata.get("dataset", {}).get("usage") != "not_permitted":
            raise RuntimeError("synthetic checkpoint lost its non-training provenance label")

    return {
        "status": "SYNTHETIC_SMOKE_PASS",
        "steps": steps,
        "device": "cpu",
        "train_loss_first": losses[0],
        "train_loss_last": losses[-1],
        "validation_loss": float(val_loss.item()),
        "checkpoint_round_trip": "pass",
        "dataset_id": "synthetic-smoke-fixture",
        "dataset_sha256": corpus_hash,
        "dataset_usage": "not_permitted",
        "real_corpus_training": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--steps", type=int, default=3)
    parser.add_argument("--seed", type=int, default=20261208)
    args = parser.parse_args()
    result = run_smoke_training(args.steps, args.seed)
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
