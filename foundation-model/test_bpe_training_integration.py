import hashlib
import json
import sys
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from core import load_checkpoint, load_tokenizer
from train import train


class BPETrainingIntegrationTests(unittest.TestCase):
    def test_bpe_training_checkpoint_and_loader_share_exact_vocabulary(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "corpus.txt"
            corpus.write_text(("नमस्ते Quantum AI 🚀 transformer training.\n" * 300), encoding="utf-8")
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({
                "manifest_version": 1,
                "datasets": [{
                    "id": "approved-bpe-fixture",
                    "name": "Approved BPE integration fixture",
                    "source_url": "https://example.org/bpe-fixture",
                    "license_id": "CC0-1.0",
                    "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                    "languages": ["hi", "en"],
                    "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
                    "usage": "train",
                    "split": "train",
                    "attribution": "Synthetic test fixture",
                    "review_status": "approved"
                }]
            }), encoding="utf-8")
            checkpoint_path = root / "bpe-model.pt"
            args = Namespace(
                text_file=str(corpus), dataset_id="approved-bpe-fixture",
                manifest=str(manifest), output=str(checkpoint_path),
                steps=2, batch_size=2, block_size=8, width=16, heads=4,
                layers=1, dropout=0.0, learning_rate=1e-3, eval_interval=1,
                seed=123, max_corpus_mb=2, warmup_steps=0, resume=None,
                cpu=True, tokenizer="bpe", tokenizer_vocab_size=280,
                tokenizer_min_frequency=2,
            )
            train(args)
            model, metadata = load_checkpoint(checkpoint_path)
            tokenizer = load_tokenizer(metadata)
            self.assertEqual(metadata["tokenizer"], "quantum-bpe-v1")
            self.assertEqual(model.config.vocab_size, tokenizer.vocab_size)
            sample = "नमस्ते 🚀 Quantum"
            encoded = tokenizer.encode(sample)
            self.assertEqual(tokenizer.decode(encoded), sample)
            logits, _ = model(torch.tensor([encoded[:min(len(encoded), model.config.block_size)]], dtype=torch.long))
            self.assertEqual(logits.shape[-1], tokenizer.vocab_size)


if __name__ == "__main__":
    unittest.main()
