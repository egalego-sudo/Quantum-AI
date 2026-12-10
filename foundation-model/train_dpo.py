"""Offline DPO fine-tuning with approved preference pairs and a frozen reference."""
from __future__ import annotations

import argparse
import hashlib
import math
import random
from pathlib import Path

import torch
from torch.nn import functional as F

from alignment import dpo_loss
from core import load_checkpoint, load_tokenizer
from reward_model import parse_preferences, validate_preference_splits_disjoint
from datasets.validate_manifest import verify_evaluation_corpus, verify_training_corpus
from train import _read_verified_corpus_snapshot


def sequence_log_probability(model, tokenizer, prompt: str, answer: str, block_size: int, device):
    prompt_ids = tokenizer.encode(prompt)
    completion_ids = tokenizer.encode("\n" + answer, add_bos=False)
    prompt_ids = prompt_ids[-max(1, block_size - 2):]
    completion_ids = completion_ids[:max(1, block_size - len(prompt_ids))]
    sequence = prompt_ids + completion_ids
    if len(sequence) < 2 or len(completion_ids) < 1:
        raise ValueError("preference example has no scoreable completion tokens")
    input_ids = torch.tensor([sequence[:-1]], dtype=torch.long, device=device)
    targets = torch.tensor(sequence[1:], dtype=torch.long, device=device)
    logits, _ = model(input_ids)
    log_probs = F.log_softmax(logits[0], dim=-1)
    positions = torch.arange(targets.numel(), device=device)
    completion_start = len(prompt_ids) - 1
    mask = positions >= completion_start
    return log_probs[positions[mask], targets[mask]].sum()


def train_dpo(args) -> Path:
    preference_path = Path(args.preference_file)
    record = verify_training_corpus(Path(args.manifest), args.dataset_id, preference_path)
    validation_path = Path(args.validation_file)
    validation_record = verify_evaluation_corpus(
        Path(args.manifest), args.validation_dataset_id, validation_path
    )
    if validation_record["split"] != "validation":
        raise ValueError("DPO checkpoint selection requires split=validation; test data is reserved for final evaluation")
    max_dataset_mb = getattr(args, "max_dataset_mb", 64)
    if validation_record["id"] == record["id"] or validation_record["sha256"] == record["sha256"]:
        raise ValueError("preference validation dataset must be distinct from the training dataset")
    if max_dataset_mb < 1:
        raise ValueError("max_dataset_mb must be positive")
    max_bytes = max_dataset_mb * 1024 * 1024
    raw = _read_verified_corpus_snapshot(
        preference_path, record["sha256"], max_bytes, "DPO preference training dataset"
    )
    validation_raw = _read_verified_corpus_snapshot(
        validation_path, validation_record["sha256"], max_bytes, "DPO preference validation dataset"
    )
    digest = hashlib.sha256(raw).hexdigest()
    validation_digest = hashlib.sha256(validation_raw).hexdigest()
    rows = parse_preferences(raw, args.max_pairs)
    validation_rows = parse_preferences(validation_raw, args.max_pairs)
    validate_preference_splits_disjoint(rows, validation_rows)
    if args.steps < 1 or args.batch_size < 1 or args.eval_interval < 1 or args.max_pairs < 2 or not math.isfinite(args.learning_rate) or args.learning_rate <= 0 or not math.isfinite(args.beta) or not 0 < args.beta < 10:
        raise ValueError("steps, batch_size, eval_interval, max_pairs, learning_rate or beta are outside safe bounds")
    if args.seed < 0:
        raise ValueError("seed must be non-negative")
    source = Path(args.checkpoint)
    policy, metadata = load_checkpoint(source, map_location="cpu")
    reference, ref_metadata = load_checkpoint(source, map_location="cpu")
    tokenizer = load_tokenizer(metadata)
    if metadata.get("tokenizer") != ref_metadata.get("tokenizer") or metadata.get("tokenizer_config") != ref_metadata.get("tokenizer_config"):
        raise ValueError("policy and reference tokenizer metadata do not match")
    device = torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    policy.to(device).eval()
    reference.to(device).eval()
    for parameter in reference.parameters():
        parameter.requires_grad_(False)
    optimizer = torch.optim.AdamW(policy.parameters(), lr=args.learning_rate)
    rng = random.Random(args.seed)
    training = rows
    validation = validation_rows

    def batch_loss(batch, update):
        pc, pr, rc, rr = [], [], [], []
        for item in batch:
            pc.append(sequence_log_probability(policy, tokenizer, item["prompt"], item["chosen"], policy.config.block_size, device))
            pr.append(sequence_log_probability(policy, tokenizer, item["prompt"], item["rejected"], policy.config.block_size, device))
            with torch.no_grad():
                rc.append(sequence_log_probability(reference, tokenizer, item["prompt"], item["chosen"], policy.config.block_size, device))
                rr.append(sequence_log_probability(reference, tokenizer, item["prompt"], item["rejected"], policy.config.block_size, device))
        return dpo_loss(torch.stack(pc), torch.stack(pr), torch.stack(rc), torch.stack(rr), beta=args.beta)

    best_validation = math.inf
    best_state = None
    for step in range(1, args.steps + 1):
        policy.eval()  # Disable dropout for a stable policy/reference likelihood ratio.
        batch = [training[rng.randrange(len(training))] for _ in range(min(args.batch_size, len(training)))]
        loss, metrics = batch_loss(batch, True)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(policy.parameters(), 1.0)
        optimizer.step()
        if step == 1 or step % args.eval_interval == 0 or step == args.steps:
            policy.eval()
            with torch.no_grad():
                vals = [float(batch_loss([item], False)[0].item()) for item in validation]
            validation_loss = sum(vals) / len(vals)
            print(f"step={step} dpo_loss={loss.item():.5f} validation_loss={validation_loss:.5f} preference_accuracy={metrics['preference_accuracy'].item():.4f}")
            if math.isfinite(validation_loss) and validation_loss < best_validation:
                best_validation = validation_loss
                best_state = {k: v.detach().cpu().clone() for k, v in policy.state_dict().items()}
    if best_state is None:
        raise RuntimeError("DPO training produced no finite validation checkpoint")
    payload = torch.load(source, map_location="cpu", weights_only=True)
    payload["state_dict"] = best_state
    prior_alignment = metadata.get("alignment")
    if prior_alignment is not None and not isinstance(prior_alignment, dict):
        raise ValueError("input checkpoint alignment provenance is malformed")
    payload["alignment"] = {
        "method": "DPO",
        "parent_alignment": prior_alignment,
        "reference_checkpoint_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "preference_dataset": {"id": record["id"], "sha256": digest, "usage": record["usage"], "split": record["split"], "license_id": record["license_id"], "source_url": record["source_url"]},
        "validation_preference_dataset": {"id": validation_record["id"], "sha256": validation_digest, "usage": validation_record["usage"], "split": validation_record["split"], "license_id": validation_record["license_id"], "source_url": validation_record["source_url"]},
        "beta": args.beta,
        "steps": args.steps,
        "best_validation_loss": best_validation,
        "seed": args.seed,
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
    parser.add_argument("--preference-file", required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--validation-file", required=True)
    parser.add_argument("--validation-dataset-id", required=True)
    parser.add_argument("--manifest", default=str(Path(__file__).with_name("datasets") / "manifest.json"))
    parser.add_argument("--output", default="quantum-dpo.pt")
    parser.add_argument("--steps", type=int, default=500)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--learning-rate", type=float, default=5e-6)
    parser.add_argument("--beta", type=float, default=0.1)
    parser.add_argument("--eval-interval", type=int, default=50)
    parser.add_argument("--max-pairs", type=int, default=100000)
    parser.add_argument("--max-dataset-mb", type=int, default=64)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cpu", action="store_true")
    args = parser.parse_args()
    print(train_dpo(args))


if __name__ == "__main__":
    main()
