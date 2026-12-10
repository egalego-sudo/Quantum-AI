import hashlib
import json
import sys
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from core import load_checkpoint
from reward_model import train_reward_model, validate_preference_splits_disjoint
from train import train
from train_dpo import train_dpo
from train_ppo import train_ppo


def write_approved(path: Path, manifest: Path, dataset_id: str):
    validation = path.with_name(f"{dataset_id}-validation.txt")
    validation.write_text(("held-out evaluation fixture. " * 80), encoding="utf-8")
    train_record = {
        "id": dataset_id, "name": "Synthetic reviewed fixture",
        "source_url": "https://example.org/reviewed-fixture",
        "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "languages": ["en"], "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "usage": "train", "split": "train", "attribution": "Synthetic test fixture",
        "review_status": "approved",
        "source_revision": "0123456789abcdef0123456789abcdef01234567",
        "source_files": ["synthetic-test-fixture.txt"],
        "reviewed_by": "automated-test-fixture", "reviewed_at": "2026-12-06",
        "review_evidence": "synthetic fixture; no external corpus rights implied",
        "privacy_review": True, "commercial_use_approved": True,
    }
    evaluation_record = {
        "id": f"{dataset_id}-validation", "name": "Synthetic held-out validation fixture",
        "source_url": "https://example.org/validation-fixture",
        "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "languages": ["en"], "sha256": hashlib.sha256(validation.read_bytes()).hexdigest(),
        "usage": "evaluate", "split": "validation", "attribution": "Synthetic validation fixture",
        "review_status": "approved", "source_revision": "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
        "source_files": ["synthetic-validation-fixture.txt"],
        "reviewed_by": "automated-test-fixture", "reviewed_at": "2026-12-06",
        "review_evidence": "synthetic fixture; no external corpus rights implied",
        "privacy_review": True,
    }
    manifest.write_text(json.dumps({
        "manifest_version": 1, "datasets": [train_record, evaluation_record]
    }), encoding="utf-8")
    return validation


def write_approved_pair_manifest(training: Path, validation: Path, manifest: Path, dataset_id: str):
    validation.write_text(
        json.dumps({"id": "v1", "prompt": "Explain the sky", "chosen": "It appears blue", "rejected": "It is made of metal"}) + "\n" +
        json.dumps({"id": "v2", "prompt": "Name a fruit", "chosen": "Mango is a fruit", "rejected": "A chair is a fruit"}) + "\n",
        encoding="utf-8",
    )
    train_record = {
        "id": dataset_id, "name": "Synthetic approved preference training fixture",
        "source_url": "https://example.org/preferences-train", "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/", "languages": ["en"],
        "sha256": hashlib.sha256(training.read_bytes()).hexdigest(), "usage": "train", "split": "train",
        "attribution": "Synthetic test fixture", "review_status": "approved",
        "source_revision": "0123456789abcdef0123456789abcdef01234567",
        "source_files": ["synthetic-preferences-train.jsonl"], "reviewed_by": "automated-test-fixture",
        "reviewed_at": "2026-12-10", "review_evidence": "synthetic fixture only",
        "privacy_review": True, "commercial_use_approved": True,
    }
    validation_record = {
        "id": f"{dataset_id}-validation", "name": "Synthetic independent preference validation fixture",
        "source_url": "https://example.org/preferences-validation", "license_id": "CC0-1.0",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/", "languages": ["en"],
        "sha256": hashlib.sha256(validation.read_bytes()).hexdigest(), "usage": "evaluate", "split": "validation",
        "attribution": "Synthetic validation fixture", "review_status": "approved",
        "source_revision": "abcdefabcdefabcdefabcdefabcdefabcdefabcd",
        "source_files": ["synthetic-preferences-validation.jsonl"], "reviewed_by": "automated-test-fixture",
        "reviewed_at": "2026-12-10", "review_evidence": "synthetic fixture only",
        "privacy_review": True,
    }
    manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [train_record, validation_record]}), encoding="utf-8")
    return validation_record["id"]


class AlignmentPipelineTests(unittest.TestCase):
    def test_reward_dpo_and_ppo_training_artifacts_round_trip(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "pretrain.txt"
            corpus.write_text(("small model training text repeated for a stable fixture.\n" * 250), encoding="utf-8")
            corpus_manifest = root / "pretrain-manifest.json"
            validation = write_approved(corpus, corpus_manifest, "approved-pretrain-fixture")
            base = root / "base.pt"
            train(Namespace(
                text_file=str(corpus), dataset_id="approved-pretrain-fixture",
                validation_file=str(validation), validation_dataset_id="approved-pretrain-fixture-validation",
                manifest=str(corpus_manifest), output=str(base), steps=2,
                batch_size=2, block_size=16, width=16, heads=4, layers=1,
                dropout=0.0, learning_rate=1e-3, eval_interval=1, seed=11,
                max_corpus_mb=2, warmup_steps=0, resume=None, init_checkpoint=None,
                cpu=True, tokenizer="byte", tokenizer_vocab_size=280, tokenizer_min_frequency=2,
            ))

            preferences = root / "preferences.jsonl"
            preferences.write_text(
                json.dumps({"id":"p1","prompt":"Say hello","chosen":"Hello there","rejected":"Go away"}) + "\n" +
                json.dumps({"id":"p2","prompt":"Name a color","chosen":"Blue","rejected":"No answer"}) + "\n",
                encoding="utf-8")
            preference_manifest = root / "preferences-manifest.json"
            validation_preferences = root / "preferences-validation.jsonl"
            validation_preference_id = write_approved_pair_manifest(
                preferences, validation_preferences, preference_manifest, "approved-preference-fixture"
            )

            reward = root / "reward.pt"
            train_reward_model(Namespace(
                checkpoint=str(base), preference_file=str(preferences),
                dataset_id="approved-preference-fixture", validation_file=str(validation_preferences),
                validation_dataset_id=validation_preference_id, manifest=str(preference_manifest),
                output=str(reward), steps=2, batch_size=1, learning_rate=1e-3,
                eval_interval=1, max_pairs=20, seed=12, cpu=True,
            ))
            reward_payload = torch.load(reward, map_location="cpu", weights_only=True)
            self.assertEqual(reward_payload["format"], "quantum-reward-model-v1")
            self.assertIn("reward_state_dict", reward_payload)
            self.assertEqual(reward_payload["dataset"]["id"], "approved-preference-fixture")
            self.assertEqual(reward_payload["validation_dataset"]["id"], validation_preference_id)

            dpo = root / "dpo.pt"
            train_dpo(Namespace(
                checkpoint=str(base), preference_file=str(preferences),
                dataset_id="approved-preference-fixture", validation_file=str(validation_preferences),
                validation_dataset_id=validation_preference_id, manifest=str(preference_manifest),
                output=str(dpo), steps=2, batch_size=1, learning_rate=1e-4,
                beta=0.1, eval_interval=1, max_pairs=20, seed=13, cpu=True,
            ))
            dpo_model, dpo_meta = load_checkpoint(dpo)
            self.assertEqual(dpo_meta["alignment"]["method"], "DPO")
            self.assertEqual(dpo_meta["alignment"]["preference_dataset"]["id"], "approved-preference-fixture")
            self.assertEqual(dpo_meta["alignment"]["validation_preference_dataset"]["id"], validation_preference_id)
            self.assertEqual(dpo_model.config.vocab_size, 258)

            # PPO's reward model must be fitted against the exact policy checkpoint it scores.
            train_reward_model(Namespace(
                checkpoint=str(dpo), preference_file=str(preferences),
                dataset_id="approved-preference-fixture", validation_file=str(validation_preferences),
                validation_dataset_id=validation_preference_id, manifest=str(preference_manifest),
                output=str(reward), steps=2, batch_size=1, learning_rate=1e-3,
                eval_interval=1, max_pairs=20, seed=15, cpu=True,
            ))
            reward_payload = torch.load(reward, map_location="cpu", weights_only=True)

            prompts = root / "prompts.jsonl"
            prompts.write_text(
                json.dumps({"id":"q1","prompt":"Say hello"}) + "\n" +
                json.dumps({"id":"q2","prompt":"Name a color"}) + "\n",
                encoding="utf-8")
            prompt_manifest = root / "prompts-manifest.json"
            write_approved(prompts, prompt_manifest, "approved-prompt-fixture")
            ppo = root / "ppo.pt"
            train_ppo(Namespace(
                checkpoint=str(dpo), reward_checkpoint=str(reward),
                prompt_file=str(prompts), dataset_id="approved-prompt-fixture",
                manifest=str(prompt_manifest), output=str(ppo), steps=1,
                batch_size=2, ppo_epochs=1, max_new_tokens=2, learning_rate=1e-5,
                clip_epsilon=0.2, value_coefficient=0.5, temperature=1.0,
                top_k=8, max_prompts=20, seed=14, cpu=True,
            ))
            ppo_model, ppo_meta = load_checkpoint(ppo)
            self.assertEqual(ppo_meta["alignment"]["method"], "PPO")
            self.assertEqual(ppo_meta["alignment"]["parent_alignment"]["method"], "DPO")
            self.assertEqual(
                ppo_meta["alignment"]["parent_alignment"]["validation_preference_dataset"]["id"],
                validation_preference_id,
            )
            self.assertEqual(
                ppo_meta["alignment"]["reward_model_training_dataset"]["id"],
                "approved-preference-fixture",
            )
            self.assertEqual(
                ppo_meta["alignment"]["reward_model_validation_dataset"]["id"],
                validation_preference_id,
            )
            self.assertEqual(ppo_meta["alignment"]["prompt_dataset"]["id"], "approved-prompt-fixture")
            self.assertIn("ppo_value_head_state_dict", ppo_meta)
            self.assertEqual(ppo_model.config.vocab_size, 258)

            reward_payload["base_checkpoint_sha256"] = "f" * 64
            torch.save(reward_payload, reward)
            with self.assertRaisesRegex(ValueError, "different policy checkpoint"):
                train_ppo(Namespace(
                    checkpoint=str(dpo), reward_checkpoint=str(reward),
                    prompt_file=str(prompts), dataset_id="approved-prompt-fixture",
                    manifest=str(prompt_manifest), output=str(root / "bad-ppo.pt"), steps=1,
                    batch_size=2, ppo_epochs=1, max_new_tokens=2, learning_rate=1e-5,
                    clip_epsilon=0.2, value_coefficient=0.5, temperature=1.0,
                    top_k=8, max_prompts=20, seed=14, cpu=True,
                ))


    def test_preference_train_validation_rows_must_be_disjoint(self):
        train_rows = [{"id": "a", "prompt": "p", "chosen": "c", "rejected": "r"}]
        with self.assertRaisesRegex(ValueError, "share example IDs"):
            validate_preference_splits_disjoint(train_rows, [dict(train_rows[0])])
        duplicate_content = [{"id": "different-id", "prompt": "p", "chosen": "c", "rejected": "r"}]
        with self.assertRaisesRegex(ValueError, "contain duplicate examples"):
            validate_preference_splits_disjoint(train_rows, duplicate_content)

    def test_reward_and_dpo_reject_validation_corpus_reuse(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            training = root / "preferences-train.jsonl"
            training.write_text(
                json.dumps({"id": "p1", "prompt": "Question one", "chosen": "Good one", "rejected": "Bad one"}) + "\n" +
                json.dumps({"id": "p2", "prompt": "Question two", "chosen": "Good two", "rejected": "Bad two"}) + "\n",
                encoding="utf-8",
            )
            validation = root / "preferences-validation.jsonl"
            manifest = root / "manifest.json"
            validation_id = write_approved_pair_manifest(training, validation, manifest, "same-hash-training")
            validation.write_bytes(training.read_bytes())
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["datasets"][1]["sha256"] = hashlib.sha256(training.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            common = {
                "checkpoint": str(root / "not-loaded.pt"),
                "preference_file": str(training),
                "dataset_id": "same-hash-training",
                "validation_file": str(validation),
                "validation_dataset_id": validation_id,
                "manifest": str(manifest),
                "output": str(root / "unused.pt"),
                "steps": 1, "batch_size": 1, "learning_rate": 1e-4,
                "eval_interval": 1, "max_pairs": 20, "seed": 1, "cpu": True,
            }
            with self.assertRaisesRegex(ValueError, "sha256 is duplicated"):
                train_reward_model(Namespace(**common))
            with self.assertRaisesRegex(ValueError, "sha256 is duplicated"):
                train_dpo(Namespace(**common, beta=0.1))


if __name__ == "__main__":
    unittest.main()
