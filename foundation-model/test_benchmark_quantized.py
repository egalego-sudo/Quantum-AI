import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from benchmark_quantized import compare
from core import ModelConfig, QuantumGPT
from quantize import export_int8


class QuantizedBenchmarkTests(unittest.TestCase):
    def test_fp32_int8_quality_and_latency_report(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            model = QuantumGPT(ModelConfig(block_size=8, n_embd=16, n_head=4, n_layer=1))
            checkpoint = root / "model.pt"
            torch.save({
                "format": "quantum-gpt-research-v1",
                "tokenizer": "utf8-byte-v1",
                "config": model.config_dict(),
                "state_dict": model.state_dict(),
                "training": {"steps": 1},
            }, checkpoint)
            quantized = root / "model-int8.ts"
            export_int8(checkpoint, quantized)
            corpus = root / "heldout.txt"
            corpus.write_text("A held out language modeling evaluation corpus. " * 8, encoding="utf-8")
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({
                "manifest_version": 1,
                "datasets": [{
                    "id": "approved-heldout",
                    "name": "Held-out benchmark fixture",
                    "source_url": "https://example.org/heldout",
                    "license_id": "CC0-1.0",
                    "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                    "languages": ["en"],
                    "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
                    "usage": "evaluate",
                    "split": "test",
                    "attribution": "Synthetic held-out test fixture",
                    "review_status": "approved",
                    "source_revision": "0123456789abcdef0123456789abcdef01234567",
                    "source_files": ["synthetic-test-fixture.txt"],
                    "reviewed_by": "automated-test-fixture",
                    "reviewed_at": "2026-12-06",
                    "review_evidence": "synthetic fixture; no external corpus rights implied",
                    "privacy_review": True,
                    "commercial_use_approved": True,
                }]
            }), encoding="utf-8")
            report = compare(checkpoint, quantized, corpus, "approved-heldout", manifest,
                             warmup=1, iterations=2, max_batches=2, seed=4)
            self.assertGreater(report["metrics"]["targets"], 0)
            self.assertIn("top1_agreement", report["metrics"])
            self.assertGreater(report["metrics"]["int8"]["latency"]["median_ms"], 0)
            self.assertEqual(report["hardware"]["device"], "cpu")


if __name__ == "__main__":
    unittest.main()
