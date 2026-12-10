import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

import torch

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from core import ModelConfig, QuantumGPT
from evaluate import evaluate_checkpoint, write_report


class EvaluationTests(unittest.TestCase):
    def _fixtures(self, root: Path, usage="evaluate", split="test"):
        corpus = root / "heldout.txt"
        corpus.write_text(("नमस्ते Quantum AI benchmark. " * 8), encoding="utf-8")
        digest = hashlib.sha256(corpus.read_bytes()).hexdigest()
        manifest = root / "manifest.json"
        manifest.write_text(json.dumps({
            "manifest_version": 1,
            "datasets": [{
                "id": "heldout-hi-en", "name": "Held-out Hindi English fixture",
                "source_url": "https://example.org/heldout",
                "license_id": "CC-BY-4.0",
                "license_url": "https://creativecommons.org/licenses/by/4.0/",
                "languages": ["hi", "en"], "sha256": digest,
                "usage": usage, "split": split,
                "attribution": "Synthetic unit-test fixture",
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
        model = QuantumGPT(ModelConfig(block_size=16, n_embd=16, n_head=4, n_layer=1))
        checkpoint = root / "model.pt"
        torch.save({
            "format": "quantum-gpt-research-v1",
            "tokenizer": "utf8-byte-v1",
            "config": model.config_dict(),
            "state_dict": model.state_dict(),
            "dataset": {"id": "training-fixture", "sha256": "a" * 64, "usage": "train", "split": "train", "license_id": "CC0", "source_url": "https://example.org/train"},
            "evaluation_dataset": {"id": "selection-validation-fixture", "sha256": "b" * 64, "usage": "evaluate", "split": "validation"},
            "training": {"steps": 3},
            "seed": 1,
        }, checkpoint)
        return checkpoint, corpus, manifest

    def test_evaluation_returns_finite_reproducible_metrics(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            result = evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=2)
            metrics = result["metrics"]
            self.assertGreater(metrics["evaluated_targets"], 0)
            self.assertTrue(torch.isfinite(torch.tensor(metrics["next_token_cross_entropy_nats"])).item())
            self.assertTrue(torch.isfinite(torch.tensor(metrics["perplexity"])).item())
            self.assertGreaterEqual(metrics["next_token_accuracy"], 0.0)
            self.assertLessEqual(metrics["next_token_accuracy"], 1.0)
            self.assertEqual(metrics["generated_tokens"], 2)
            self.assertEqual(result["evaluation_dataset"]["split"], "test")
            self.assertIn("not a measure of general intelligence", result["interpretation"])

    def test_report_writer_emits_valid_json_with_real_trailing_newline(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "nested" / "report.json"
            report = {"message": "नमस्ते", "score": 0.5}
            write_report(report, output)
            raw = output.read_text(encoding="utf-8")
            self.assertTrue(raw.endswith("\n"))
            self.assertFalse(raw.endswith("\\n"))
            self.assertEqual(json.loads(raw), report)

    def test_evaluation_rejects_validation_split_for_final_report(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory), usage="evaluate", split="validation")
            with self.assertRaisesRegex(ValueError, "requires split=test"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_checkpoint_validation_marked_as_test(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["evaluation_dataset"]["split"] = "test"
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "checkpoint selection provenance must identify"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_non_training_checkpoint_source(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["dataset"]["split"] = "validation"
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "checkpoint training provenance must identify"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_requires_checkpoint_validation_provenance(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload.pop("evaluation_dataset")
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "missing valid checkpoint-selection validation corpus provenance"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_symlinked_test_corpus(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            alias = corpus.with_name("heldout-alias.txt")
            alias.symlink_to(corpus)
            with self.assertRaisesRegex(ValueError, "symlink|safely read"):
                evaluate_checkpoint(checkpoint, alias, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_training_corpus_reuse(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["dataset"] = {
                "id": "heldout-hi-en", "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
                "usage": "train", "split": "train",
            }
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "distinct from the checkpoint training corpus"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_alignment_validation_reuse(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["alignment"] = {"validation_preference_dataset": {
                "id": "heldout-hi-en", "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest()
            }}
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "checkpoint alignment validation_preference_dataset"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_checkpoint_selection_dataset_reuse(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["evaluation_dataset"] = {
                "id": "heldout-hi-en", "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
                "usage": "evaluate", "split": "validation",
            }
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "distinct from the checkpoint-selection"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_training_only_dataset(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory), usage="train", split="train")
            with self.assertRaisesRegex(ValueError, "not approved for evaluation"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_hash_mismatch(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            corpus.write_text("changed after manifest approval", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)


    def test_evaluation_rejects_reuse_in_nested_ppo_parent_alignment(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["alignment"] = {
                "method": "PPO",
                "parent_alignment": {"method": "DPO", "validation_preference_dataset": {
                    "id": "earlier-validation",
                    "sha256": hashlib.sha256(corpus.read_bytes()).hexdigest(),
                }},
                "reward_model_training_dataset": {
                    "id": "reward-train", "sha256": "c" * 64,
                },
                "reward_model_validation_dataset": {
                    "id": "reward-validation", "sha256": "d" * 64,
                },
            }
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "parent_alignment.validation_preference_dataset"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)

    def test_evaluation_rejects_malformed_nested_alignment_artifact(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint, corpus, manifest = self._fixtures(Path(directory))
            payload = torch.load(checkpoint, map_location="cpu", weights_only=True)
            payload["alignment"] = {"parent_alignment": {"preference_dataset": {"id": "missing-hash"}}}
            torch.save(payload, checkpoint)
            with self.assertRaisesRegex(ValueError, "parent_alignment.preference_dataset"):
                evaluate_checkpoint(checkpoint, corpus, "heldout-hi-en", manifest, torch.device("cpu"), generation_tokens=0)


if __name__ == "__main__":
    unittest.main()
