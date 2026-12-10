"""Reproducible held-out evaluation for QUANTUM AI research checkpoints."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import time
from pathlib import Path

import torch
import torch.nn.functional as F

from core import load_checkpoint, load_tokenizer
from datasets.validate_manifest import verify_evaluation_corpus
from train import _read_verified_corpus_snapshot


@torch.no_grad()
def evaluate_checkpoint(
    checkpoint_path: Path,
    corpus_path: Path,
    dataset_id: str,
    manifest_path: Path,
    device: torch.device,
    max_corpus_mb: int = 64,
    generation_tokens: int = 32,
    seed: int = 2026,
) -> dict[str, object]:
    if max_corpus_mb < 1 or generation_tokens < 0 or seed < 0:
        raise ValueError("max_corpus_mb must be positive; generation_tokens and seed must be non-negative")
    max_bytes = max_corpus_mb * 1024 * 1024
    record = verify_evaluation_corpus(manifest_path, dataset_id, corpus_path)
    if record["split"] != "test":
        raise ValueError("final checkpoint evaluation requires split=test; validation data is reserved for checkpoint selection")
    raw = _read_verified_corpus_snapshot(
        corpus_path, record["sha256"], max_bytes, "final test corpus"
    )
    digest = hashlib.sha256(raw).hexdigest()
    text = raw.decode("utf-8")
    model, checkpoint_metadata = load_checkpoint(checkpoint_path, map_location=device)
    dataset_meta = checkpoint_metadata.get("dataset")
    selection_meta = checkpoint_metadata.get("evaluation_dataset")
    for label, metadata in (("training", dataset_meta), ("checkpoint-selection validation", selection_meta)):
        if (
            not isinstance(metadata, dict)
            or not isinstance(metadata.get("id"), str) or not metadata["id"]
            or not isinstance(metadata.get("sha256"), str)
            or len(metadata["sha256"]) != 64
            or any(char not in "0123456789abcdef" for char in metadata["sha256"])
        ):
            raise ValueError(f"checkpoint is missing valid {label} corpus provenance; final evaluation is refused")
    if dataset_meta.get("usage") != "train" or dataset_meta.get("split") != "train":
        raise ValueError("checkpoint training provenance must identify usage=train, split=train")
    if selection_meta.get("usage") != "evaluate" or selection_meta.get("split") != "validation":
        raise ValueError("checkpoint selection provenance must identify usage=evaluate, split=validation")
    checkpoint_dataset_id = dataset_meta["id"]
    checkpoint_dataset_sha = dataset_meta["sha256"]
    if checkpoint_dataset_id == record["id"] or checkpoint_dataset_sha == digest:
        raise ValueError("final test corpus must be distinct from the checkpoint training corpus")
    if selection_meta["id"] == record["id"] or selection_meta["sha256"] == digest:
        raise ValueError("final test corpus must be distinct from the checkpoint-selection validation corpus")
    alignment_meta = checkpoint_metadata.get("alignment")
    if alignment_meta is not None:
        if not isinstance(alignment_meta, dict):
            raise ValueError("checkpoint alignment provenance is invalid; final evaluation is refused")
        for field in ("preference_dataset", "validation_preference_dataset", "prompt_dataset"):
            artifact = alignment_meta.get(field)
            if artifact is None:
                continue
            if (
                not isinstance(artifact, dict)
                or not isinstance(artifact.get("id"), str) or not artifact["id"]
                or not isinstance(artifact.get("sha256"), str) or len(artifact["sha256"]) != 64
                or any(char not in "0123456789abcdef" for char in artifact["sha256"])
            ):
                raise ValueError(f"checkpoint alignment {field} provenance is invalid")
            if artifact["id"] == record["id"] or artifact["sha256"] == digest:
                raise ValueError(f"final test corpus must be distinct from checkpoint alignment {field}")
    tokenizer = load_tokenizer({"tokenizer": checkpoint_metadata.get("tokenizer", "utf8-byte-v1"),
                                "tokenizer_config": checkpoint_metadata.get("tokenizer_config")})
    tokens = torch.tensor(tokenizer.encode(text), dtype=torch.long)
    if tokens.numel() < 3:
        raise ValueError("evaluation corpus must contain at least two tokenizer IDs")
    model.to(device)
    model.eval()
    block_size = model.config.block_size

    total_loss = 0.0
    total_correct = 0
    total_targets = 0
    started = time.perf_counter()
    for start in range(0, tokens.numel() - 1, block_size):
        x = tokens[start : start + block_size]
        y = tokens[start + 1 : start + block_size + 1]
        if x.numel() == 0 or y.numel() == 0:
            continue
        length = min(x.numel(), y.numel())
        x = x[:length].unsqueeze(0).to(device)
        y = y[:length].unsqueeze(0).to(device)
        logits, _ = model(x)
        total_loss += float(F.cross_entropy(logits.reshape(-1, logits.size(-1)), y.reshape(-1), reduction="sum").item())
        total_correct += int((logits.argmax(dim=-1) == y).sum().item())
        total_targets += length
    evaluation_seconds = time.perf_counter() - started
    mean_loss = total_loss / total_targets
    perplexity = math.exp(min(mean_loss, 80.0))

    generation_seconds = 0.0
    generated_count = 0
    if generation_tokens:
        torch.manual_seed(seed)
        prompt = tokens[: min(8, tokens.numel())].unsqueeze(0).to(device)
        before = time.perf_counter()
        generated = model.generate(prompt, max_new_tokens=generation_tokens, temperature=1.0, top_k=40)
        generation_seconds = time.perf_counter() - before
        generated_count = int(generated.shape[1] - prompt.shape[1])

    return {
        "benchmark": "quantum-heldout-tokenizer-aware-lm-v2",
        "model": {
            "parameters": model.parameter_count(),
            "config": model.config_dict(),
            "checkpoint_dataset_id": checkpoint_dataset_id,
        },
        "evaluation_dataset": {
            "id": record["id"],
            "sha256": digest,
            "license_id": record["license_id"],
            "split": record["split"],
            "bytes": len(raw),
            "tokens_including_bos": int(tokens.numel()),
        },
        "metrics": {
            "next_token_cross_entropy_nats": mean_loss,
            "perplexity": perplexity,
            "next_token_accuracy": total_correct / total_targets,
            "evaluated_targets": total_targets,
            "evaluation_seconds": evaluation_seconds,
            "evaluation_tokens_per_second": total_targets / max(evaluation_seconds, 1e-12),
            "generated_tokens": generated_count,
            "generation_seconds": generation_seconds,
            "generation_tokens_per_second": generated_count / max(generation_seconds, 1e-12) if generated_count else 0.0,
        },
        "reproducibility": {
            "seed": seed,
            "device": str(device),
            "checkpoint": str(checkpoint_path),
            "checkpoint_training_metadata": checkpoint_metadata.get("training", {}),
        },
        "interpretation": "Byte-level held-out language-model metrics only; not a measure of general intelligence, factuality, reasoning, safety, or assistant quality.",
    }


def write_report(report: dict[str, object], output_path: Path) -> Path:
    """Write standards-compliant UTF-8 JSON followed by one real newline."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return output_path

def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--text-file", required=True, help="held-out UTF-8 evaluation corpus")
    parser.add_argument("--dataset-id", required=True, help="approved evaluation dataset ID in manifest")
    parser.add_argument("--manifest", default=str(Path(__file__).resolve().parent / "datasets" / "manifest.json"))
    parser.add_argument("--output", default="quantum-evaluation.json")
    parser.add_argument("--max-corpus-mb", type=int, default=64)
    parser.add_argument("--generation-tokens", type=int, default=32)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cpu", action="store_true")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")
    result = evaluate_checkpoint(
        Path(args.checkpoint), Path(args.text_file), args.dataset_id,
        Path(args.manifest), device, args.max_corpus_mb,
        args.generation_tokens, args.seed,
    )
    write_report(result, Path(args.output))
    print(json.dumps(result, ensure_ascii=False, indent=2))
