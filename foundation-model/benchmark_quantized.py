"""Compare FP32 and dynamic-INT8 TorchScript quality and latency on a held-out corpus."""
from __future__ import annotations

import argparse
import hashlib
import json
import statistics
import time
from pathlib import Path

import torch
import torch.nn.functional as F

from core import load_checkpoint, load_tokenizer
from datasets.validate_manifest import verify_evaluation_corpus


@torch.no_grad()
def compare(checkpoint: Path, quantized_path: Path, corpus: Path, dataset_id: str, manifest: Path,
            *, warmup: int = 3, iterations: int = 20, max_batches: int = 64, seed: int = 2026):
    if min(iterations, max_batches) < 1 or warmup < 0 or seed < 0:
        raise ValueError("iterations/max_batches must be positive; warmup and seed non-negative")
    record = verify_evaluation_corpus(manifest, dataset_id, corpus)
    raw = corpus.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != record["sha256"]:
        raise ValueError("held-out corpus changed after manifest verification")
    model, metadata = load_checkpoint(checkpoint, map_location="cpu")
    tokenizer = load_tokenizer(metadata)
    quantized = torch.jit.load(str(quantized_path), map_location="cpu").eval()
    model.eval()
    tokens = tokenizer.encode(raw.decode("utf-8"))
    if len(tokens) < 3:
        raise ValueError("held-out corpus is too small")
    block = model.config.block_size
    windows = []
    for start in range(0, min(len(tokens) - 1, max_batches * block), block):
        x = tokens[start:start + block]
        y = tokens[start + 1:start + block + 1]
        if x and y:
            n = min(len(x), len(y))
            windows.append((torch.tensor([x[:n]], dtype=torch.long), torch.tensor([y[:n]], dtype=torch.long)))
    if not windows:
        raise ValueError("no evaluation windows could be created")

    for _ in range(warmup):
        for x, _ in windows:
            model(x)
            quantized(x)

    fp_times, int8_times = [], []
    fp_loss = int8_loss = kl_total = 0.0
    fp_correct = int8_correct = agreed = target_count = 0
    torch.manual_seed(seed)
    for x, y in windows:
        fp_logits, _ = model(x)
        q_logits = quantized(x)
        for _ in range(iterations):
            start = time.perf_counter()
            model(x)
            fp_times.append(time.perf_counter() - start)
            start = time.perf_counter()
            quantized(x)
            int8_times.append(time.perf_counter() - start)
        fp_log = F.log_softmax(fp_logits.float(), dim=-1)
        q_log = F.log_softmax(q_logits.float(), dim=-1)
        targets = y
        count = targets.numel()
        fp_loss += float(F.nll_loss(fp_log.reshape(-1, fp_log.size(-1)), targets.reshape(-1), reduction="sum"))
        int8_loss += float(F.nll_loss(q_log.reshape(-1, q_log.size(-1)), targets.reshape(-1), reduction="sum"))
        fp_pred = fp_logits.argmax(dim=-1)
        q_pred = q_logits.argmax(dim=-1)
        fp_correct += int((fp_pred == targets).sum())
        int8_correct += int((q_pred == targets).sum())
        agreed += int((fp_pred == q_pred).sum())
        kl_total += float(F.kl_div(q_log, fp_log.exp(), reduction="sum"))
        target_count += count

    def latency(values):
        ordered = sorted(values)
        p95_index = min(len(ordered) - 1, int(0.95 * len(ordered)))
        return {"median_ms": statistics.median(ordered) * 1000, "p95_ms": ordered[p95_index] * 1000}

    return {
        "benchmark": "quantum-fp32-vs-dynamic-int8-v1",
        "dataset": {"id": record["id"], "sha256": digest, "split": record["split"], "license_id": record["license_id"]},
        "checkpoint_sha256": hashlib.sha256(checkpoint.read_bytes()).hexdigest(),
        "quantized_artifact_sha256": hashlib.sha256(quantized_path.read_bytes()).hexdigest(),
        "hardware": {"device": "cpu", "processor": __import__("platform").processor(), "torch_version": torch.__version__},
        "settings": {"warmup": warmup, "iterations": iterations, "windows": len(windows), "seed": seed},
        "metrics": {
            "targets": target_count,
            "fp32": {"cross_entropy_nats": fp_loss / target_count, "perplexity": float(torch.exp(torch.tensor(min(fp_loss / target_count, 80.0)))), "next_token_accuracy": fp_correct / target_count, "latency": latency(fp_times)},
            "int8": {"cross_entropy_nats": int8_loss / target_count, "perplexity": float(torch.exp(torch.tensor(min(int8_loss / target_count, 80.0)))), "next_token_accuracy": int8_correct / target_count, "latency": latency(int8_times)},
            "top1_agreement": agreed / target_count,
            "mean_fp32_to_int8_kl_nats": kl_total / target_count,
            "median_latency_speedup": statistics.median(fp_times) / max(statistics.median(int8_times), 1e-12),
        },
        "interpretation": "Measurements apply only to this CPU, checkpoint, tokenizer, and held-out corpus. They do not establish Android-device latency or general model quality.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--quantized", required=True)
    parser.add_argument("--text-file", required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--manifest", default=str(Path(__file__).with_name("datasets") / "manifest.json"))
    parser.add_argument("--output", default="quantization-comparison.json")
    parser.add_argument("--warmup", type=int, default=3)
    parser.add_argument("--iterations", type=int, default=20)
    parser.add_argument("--max-batches", type=int, default=64)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()
    report = compare(Path(args.checkpoint), Path(args.quantized), Path(args.text_file), args.dataset_id,
                     Path(args.manifest), warmup=args.warmup, iterations=args.iterations,
                     max_batches=args.max_batches, seed=args.seed)
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
