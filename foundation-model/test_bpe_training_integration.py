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


def approved_manifest(corpus: Path, manifest: Path, dataset_id: str):
    validation = corpus.with_name(f"{dataset_id}-validation.txt")
    validation.write_text(("held-out Hindi English validation fixture. नमस्ते। " * 80), encoding="utf-8")
    train_record = {
        "id": dataset_id, "name": "Synthetic approved test fixture",
        "source_url": "https://example.org/test-fixture",
        "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "languages": ["hi", "en"],
        "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
        "usage": "train", "split": "train",
        "attribution": "Synthetic test fixture", "review_status": "approved",
        "source_revision": "0123456789abcdef0123456789abcdef01234567",
        "source_files": ["synthetic-test-fixture.txt"],
        "reviewed_by": "automated-test-fixture",
        "reviewed_at": "2026-12-06",
        "review_evidence": "synthetic fixture; no external corpus rights implied",
        "privacy_review": True, "commercial_use_approved": True,
    }
    evaluation_record = {
        "id": f"{dataset_id}-validation", "name": "Synthetic held-out validation fixture",
        "source_url": "https://example.org/validation-fixture",
        "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "languages": ["hi", "en"],
        "sha256": hashlib.sha256(validation.read_bytes()).hexdigest(),
        "usage": "evaluate", "split": "validation",
        "attribution": "Synthetic validation fixture", "review_status": "approved",
        "source_revision": "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
        "source_files": ["synthetic-validation-fixture.txt"],
        "reviewed_by": "automated-test-fixture",
        "reviewed_at": "2026-12-06",
        "review_evidence": "synthetic fixture; no external corpus rights implied",
        "privacy_review": True,
    }
    manifest.write_text(json.dumps({
        "manifest_version": 1, "datasets": [train_record, evaluation_record]
    }), encoding="utf-8")
    return validation


def args_for(corpus, manifest, output, dataset_id, tokenizer="bpe", init_checkpoint=None):
    validation = corpus.with_name(f"{dataset_id}-validation.txt")
    return Namespace(
        text_file=str(corpus), dataset_id=dataset_id,
        validation_file=str(validation), validation_dataset_id=f"{dataset_id}-validation",
        manifest=str(manifest),
        output=str(output), steps=2, batch_size=2, block_size=8,
        width=16, heads=4, layers=1, dropout=0.0, learning_rate=1e-3,
        eval_interval=1, seed=123, max_corpus_mb=2, warmup_steps=0,
        resume=None, init_checkpoint=init_checkpoint, cpu=True,
        tokenizer=tokenizer, tokenizer_vocab_size=280, tokenizer_min_frequency=2,
    )


class BPETrainingIntegrationTests(unittest.TestCase):
    def test_bpe_training_checkpoint_and_loader_share_exact_vocabulary(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "corpus.txt"
            corpus.write_text(("नमस्ते Quantum AI 🚀 transformer training.\n" * 300), encoding="utf-8")
            manifest = root / "manifest.json"
            approved_manifest(corpus, manifest, "approved-bpe-fixture")
            checkpoint_path = root / "bpe-model.pt"
            train(args_for(corpus, manifest, checkpoint_path, "approved-bpe-fixture"))
            model, metadata = load_checkpoint(checkpoint_path)
            tokenizer = load_tokenizer(metadata)
            self.assertEqual(metadata["tokenizer"], "quantum-bpe-v1")
            self.assertEqual(model.config.vocab_size, tokenizer.vocab_size)
            sample = "नमस्ते 🚀 Quantum"
            encoded = tokenizer.encode(sample)
            self.assertEqual(tokenizer.decode(encoded), sample)
            logits, _ = model(torch.tensor([encoded[:min(len(encoded), model.config.block_size)]], dtype=torch.long))
            self.assertEqual(logits.shape[-1], tokenizer.vocab_size)

    def test_supervised_finetuning_initializes_from_validated_checkpoint(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "corpus.txt"
            corpus.write_text(("prompt: नमस्ते\nresponse: नमस्ते Quantum AI\n" * 400), encoding="utf-8")
            manifest = root / "manifest.json"
            approved_manifest(corpus, manifest, "approved-sft-fixture")
            base = root / "base.pt"
            train(args_for(corpus, manifest, base, "approved-sft-fixture"))
            source_hash = hashlib.sha256(base.read_bytes()).hexdigest()
            instruction_corpus = root / "instruction-corpus.txt"
            instruction_corpus.write_text(("### Instruction: greet the user\n### Response: नमस्ते! Quantum AI आपकी सहायता के लिए तैयार है।\n" * 300), encoding="utf-8")
            instruction_manifest = root / "instruction-manifest.json"
            approved_manifest(instruction_corpus, instruction_manifest, "approved-sft-fixture")
            output = root / "sft.pt"
            train(args_for(instruction_corpus, instruction_manifest, output, "approved-sft-fixture", init_checkpoint=str(base)))
            model, metadata = load_checkpoint(output)
            self.assertEqual(model.config.vocab_size, load_tokenizer(metadata).vocab_size)
            self.assertEqual(metadata["training"]["mode"], "supervised-fine-tuning")
            self.assertEqual(metadata["training"]["initialized_from_checkpoint_sha256"], source_hash)


if __name__ == "__main__":
    unittest.main()
