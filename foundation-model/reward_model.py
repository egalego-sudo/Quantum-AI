"""Pairwise Bradley-Terry reward-model training for approved preference JSONL."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

from core import QuantumGPT, load_checkpoint, load_tokenizer
from datasets.validate_manifest import verify_evaluation_corpus, verify_training_corpus
from train import _read_verified_corpus_snapshot


def parse_preferences(raw: bytes, max_pairs: int = 100_000) -> list[dict[str, str]]:
    """Parse preference rows from the exact byte snapshot approved by the manifest."""
    try:
        decoded = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("preference dataset must be UTF-8") from exc
    rows = []
    seen = set()
    for line_no, line in enumerate(decoded.splitlines(), 1):
        if not line.strip():
            continue
        if len(rows) >= max_pairs:
            raise ValueError("preference dataset exceeds configured pair limit")
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid preference JSON on line {line_no}") from exc
        if not isinstance(item, dict) or set(item) != {"id", "prompt", "chosen", "rejected"}:
            raise ValueError(f"preference line {line_no} must contain exactly id, prompt, chosen, rejected")
        if any(not isinstance(item[k], str) or not item[k].strip() for k in item):
            raise ValueError(f"preference line {line_no} contains empty or non-text fields")
        if item["id"] in seen:
            raise ValueError(f"duplicate preference id: {item['id']}")
        if max(len(item["prompt"]), len(item["chosen"]), len(item["rejected"])) > 8000:
            raise ValueError(f"preference line {line_no} exceeds text limits")
        seen.add(item["id"])
        rows.append(item)
    if len(rows) < 2:
        raise ValueError("at least two reviewed preference pairs are required")
    return rows


def validate_preference_splits_disjoint(
    training_rows: list[dict[str, str]], validation_rows: list[dict[str, str]]
) -> None:
    """Reject repeated IDs or identical prompt/answer triples across the split boundary."""
    training_ids = {item["id"] for item in training_rows}
    validation_ids = {item["id"] for item in validation_rows}
    if training_ids & validation_ids:
        raise ValueError("preference training and validation datasets share example IDs")
    training_examples = {
        (item["prompt"], item["chosen"], item["rejected"]) for item in training_rows
    }
    if any(
        (item["prompt"], item["chosen"], item["rejected"]) in training_examples
        for item in validation_rows
    ):
        raise ValueError("preference training and validation datasets contain duplicate examples")


def load_preferences(path: Path, max_pairs: int = 100_000) -> list[dict[str, str]]:
    """Compatibility wrapper; governed trainers should call parse_preferences on verified bytes."""
    return parse_preferences(path.read_bytes(), max_pairs=max_pairs)


class PreferenceRewardModel(nn.Module):
    def __init__(self, base: QuantumGPT):
        super().__init__()
        self.base = base
        self.reward_head = nn.Linear(base.config.n_embd, 1)

    def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        hidden = self.base.hidden_states(input_ids)
        mask = attention_mask.to(hidden.dtype).unsqueeze(-1)
        pooled = (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp_min(1.0)
        return self.reward_head(pooled).squeeze(-1)


def encode_pair(tokenizer, prompt: str, answer: str, block_size: int) -> list[int]:
    ids = tokenizer.encode(prompt + "\n" + answer)
    if len(ids) > block_size:
        prompt_ids = tokenizer.encode(prompt)
        answer_ids = tokenizer.encode("\n" + answer, add_bos=False)
        keep_prompt = max(1, block_size // 2)
        ids = prompt_ids[-keep_prompt:] + answer_ids[-(block_size - keep_prompt):]
    return ids[-block_size:]


def collate(sequences: list[list[int]], pad_id: int, device: torch.device):
    width = max(len(x) for x in sequences)
    ids = torch.full((len(sequences), width), pad_id, dtype=torch.long)
    mask = torch.zeros((len(sequences), width), dtype=torch.bool)
    for index, seq in enumerate(sequences):
        ids[index, :len(seq)] = torch.tensor(seq, dtype=torch.long)
        mask[index, :len(seq)] = True
    return ids.to(device), mask.to(device)


def train_reward_model(args) -> Path:
    source = Path(args.checkpoint)
    dataset = Path(args.preference_file)
    record = verify_training_corpus(Path(args.manifest), args.dataset_id, dataset)
    validation_path = Path(args.validation_file)
    validation_record = verify_evaluation_corpus(
        Path(args.manifest), args.validation_dataset_id, validation_path
    )
    if validation_record["split"] != "validation":
        raise ValueError("reward-model checkpoint selection requires split=validation; test data is reserved for final evaluation")
    max_dataset_mb = getattr(args, "max_dataset_mb", 64)
    if validation_record["id"] == record["id"] or validation_record["sha256"] == record["sha256"]:
        raise ValueError("preference validation dataset must be distinct from the training dataset")
    if max_dataset_mb < 1:
        raise ValueError("max_dataset_mb must be positive")
    max_bytes = max_dataset_mb * 1024 * 1024
    raw = _read_verified_corpus_snapshot(
        dataset, record["sha256"], max_bytes, "preference training dataset"
    )
    validation_raw = _read_verified_corpus_snapshot(
        validation_path, validation_record["sha256"], max_bytes, "preference validation dataset"
    )
    digest = hashlib.sha256(raw).hexdigest()
    validation_digest = hashlib.sha256(validation_raw).hexdigest()
    rows = parse_preferences(raw, args.max_pairs)
    validation_rows = parse_preferences(validation_raw, args.max_pairs)
    validate_preference_splits_disjoint(rows, validation_rows)
    if args.steps < 1 or args.batch_size < 1 or args.eval_interval < 1 or args.max_pairs < 2 or not math.isfinite(args.learning_rate) or args.learning_rate <= 0:
        raise ValueError("steps, batch_size, eval_interval, max_pairs or learning_rate are invalid")
    if args.seed < 0:
        raise ValueError("seed must be non-negative")
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    base, metadata = load_checkpoint(source, map_location="cpu")
    tokenizer = load_tokenizer(metadata)
    device = torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")
    reward_model = PreferenceRewardModel(base).to(device)
    optimizer = torch.optim.AdamW(reward_model.parameters(), lr=args.learning_rate)
    rng = random.Random(args.seed)
    training = rows
    validation = validation_rows
    cache = []
    for item in training + validation:
        cache.append((
            encode_pair(tokenizer, item["prompt"], item["chosen"], base.config.block_size),
            encode_pair(tokenizer, item["prompt"], item["rejected"], base.config.block_size),
        ))
    best_loss = math.inf
    best_state = None
    for step in range(1, args.steps + 1):
        batch = [cache[rng.randrange(len(training))] for _ in range(min(args.batch_size, len(training)))]
        chosen, chosen_mask = collate([x[0] for x in batch], tokenizer.pad_id, device)
        rejected, rejected_mask = collate([x[1] for x in batch], tokenizer.pad_id, device)
        reward_model.train()
        chosen_scores = reward_model(chosen, chosen_mask)
        rejected_scores = reward_model(rejected, rejected_mask)
        loss = -F.logsigmoid(chosen_scores - rejected_scores).mean()
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(reward_model.parameters(), 1.0)
        optimizer.step()
        if step == 1 or step % args.eval_interval == 0 or step == args.steps:
            reward_model.eval()
            with torch.no_grad():
                val_losses = []
                for item in validation:
                    cids, cmask = collate([encode_pair(tokenizer, item["prompt"], item["chosen"], base.config.block_size)], tokenizer.pad_id, device)
                    rids, rmask = collate([encode_pair(tokenizer, item["prompt"], item["rejected"], base.config.block_size)], tokenizer.pad_id, device)
                    val_losses.append(float(-F.logsigmoid(reward_model(cids, cmask) - reward_model(rids, rmask)).item()))
                val_loss = sum(val_losses) / len(val_losses)
            print(f"step={step} train_loss={loss.item():.5f} validation_loss={val_loss:.5f}")
            if math.isfinite(val_loss) and val_loss < best_loss:
                best_loss = val_loss
                best_state = {k: v.detach().cpu().clone() for k, v in reward_model.state_dict().items()}
    if best_state is None:
        raise RuntimeError("reward training produced no finite validation checkpoint")
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "format": "quantum-reward-model-v1",
        "base_checkpoint_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "base_config": base.config_dict(),
        "tokenizer": metadata.get("tokenizer", "utf8-byte-v1"),
        "tokenizer_config": metadata.get("tokenizer_config"),
        "reward_state_dict": best_state,
        "dataset": {"id": record["id"], "sha256": digest, "usage": record["usage"], "split": record["split"], "license_id": record["license_id"], "source_url": record["source_url"]},
        "validation_dataset": {"id": validation_record["id"], "sha256": validation_digest, "usage": validation_record["usage"], "split": validation_record["split"], "license_id": validation_record["license_id"], "source_url": validation_record["source_url"]},
        "training": {"steps": args.steps, "seed": args.seed, "batch_size": args.batch_size, "best_validation_loss": best_loss, "pairs": len(rows), "device": str(device)},
    }
    temporary = output.with_suffix(output.suffix + ".tmp")
    torch.save(payload, temporary)
    temporary.replace(output)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--preference-file", required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--validation-file", required=True)
    parser.add_argument("--validation-dataset-id", required=True)
    parser.add_argument("--manifest", default=str(Path(__file__).with_name("datasets") / "manifest.json"))
    parser.add_argument("--output", default="quantum-reward.pt")
    parser.add_argument("--steps", type=int, default=500)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--learning-rate", type=float, default=1e-5)
    parser.add_argument("--eval-interval", type=int, default=50)
    parser.add_argument("--max-pairs", type=int, default=100000)
    parser.add_argument("--max-dataset-mb", type=int, default=64)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cpu", action="store_true")
    args = parser.parse_args()
    print(train_reward_model(args))


if __name__ == "__main__":
    main()
