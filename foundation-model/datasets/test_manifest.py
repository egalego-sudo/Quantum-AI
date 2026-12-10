"""Tests for dataset manifest governance validation."""
import unittest
import hashlib
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

try:
    from .validate_manifest import _read_manifest, _sha256_regular_file, validate_manifest, verify_evaluation_corpus, verify_training_corpus
except ImportError:  # Support direct execution from the repository root.
    from validate_manifest import _read_manifest, _sha256_regular_file, validate_manifest, verify_evaluation_corpus, verify_training_corpus


def valid_record(**overrides):
    record = {
        "id": "sample-en-v1",
        "name": "Sample dataset",
        "source_url": "https://example.org/dataset",
        "license_id": "CC-BY-4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "languages": ["en", "hi"],
        "sha256": "a" * 64,
        "usage": "evaluate",
        "split": "test",
        "attribution": "Attribution as specified by the source",
        "review_status": "approved",
        "source_revision": "0123456789abcdef0123456789abcdef01234567",
        "source_files": ["data/train-00000.parquet"],
        "reviewed_by": "maintainer-review",
        "reviewed_at": "2026-12-06",
        "review_evidence": "docs/corpus-review.md",
        "privacy_review": True,
        "commercial_use_approved": True,
    }
    record.update(overrides)
    return record


class DatasetManifestTests(unittest.TestCase):
    def test_empty_manifest_is_valid(self):
        self.assertEqual(validate_manifest({"manifest_version": 1, "datasets": []}), [])

    def test_valid_record_is_accepted(self):
        self.assertEqual(
            validate_manifest({"manifest_version": 1, "datasets": [valid_record()]}),
            [],
        )

    def test_unknown_permission_is_rejected(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(usage="public")],
        })
        self.assertTrue(any(".usage" in error for error in errors))

    def test_training_requires_approved_review(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(usage="train", split="train", review_status="pending")],
        })
        self.assertTrue(any("requires approved" in error for error in errors))

    def test_test_split_cannot_be_training_data(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(usage="train", split="test")],
        })
        self.assertTrue(any("requires split=train" in error for error in errors))

    def test_approved_training_requires_provenance_privacy_and_commercial_review(self):
        record = valid_record(usage="train", split="train")
        record.pop("source_revision")
        record["privacy_review"] = False
        record["commercial_use_approved"] = False
        errors = validate_manifest({"manifest_version": 1, "datasets": [record]})
        self.assertTrue(any("source_revision" in error for error in errors))
        self.assertTrue(any("privacy_review=true" in error for error in errors))
        self.assertTrue(any("commercial_use_approved=true" in error for error in errors))

    def test_approved_record_rejects_mutable_source_revision(self):
        for revision in ("main", "v27.0", "0123456789abcdef"):
            with self.subTest(revision=revision):
                errors = validate_manifest({
                    "manifest_version": 1,
                    "datasets": [valid_record(source_revision=revision)],
                })
                self.assertTrue(any("immutable 40-character lowercase commit SHA" in error for error in errors))

    def test_evaluation_record_must_use_held_out_split(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(usage="evaluate", split="train")],
        })
        self.assertTrue(any("evaluation use requires" in error for error in errors))

    def test_approved_evaluation_requires_provenance_and_privacy_review(self):
        record = valid_record()
        record.pop("review_evidence")
        record["privacy_review"] = False
        errors = validate_manifest({"manifest_version": 1, "datasets": [record]})
        self.assertTrue(any("review_evidence" in error for error in errors))
        self.assertTrue(any("privacy_review=true" in error for error in errors))

    def test_non_https_source_is_rejected(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(source_url="http://example.org/data")],
        })
        self.assertTrue(any("source_url" in error for error in errors))

    def test_bad_hash_is_rejected(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(sha256="NOT-A-HASH")],
        })
        self.assertTrue(any("sha256" in error for error in errors))

    def test_duplicate_id_and_hash_are_rejected(self):
        record = valid_record()
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [record, dict(record, name="Second record")],
        })
        self.assertTrue(any("id is duplicated" in error for error in errors))
        self.assertTrue(any("sha256 is duplicated" in error for error in errors))

    def test_boolean_size_is_rejected(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(size_bytes=True)],
        })
        self.assertTrue(any("size_bytes" in error for error in errors))

    def test_unhashable_permission_value_is_rejected_without_crashing(self):
        errors = validate_manifest({
            "manifest_version": 1,
            "datasets": [valid_record(usage=["train"], split={}, review_status=[])],
        })
        self.assertTrue(any(".usage" in error for error in errors))
        self.assertTrue(any(".split" in error for error in errors))
        self.assertTrue(any(".review_status" in error for error in errors))

    def test_boolean_manifest_version_is_rejected(self):
        errors = validate_manifest({"manifest_version": True, "datasets": []})
        self.assertTrue(any("manifest_version" in error for error in errors))

    def test_non_object_record_is_rejected(self):
        errors = validate_manifest({"manifest_version": 1, "datasets": ["bad"]})
        self.assertTrue(any("must be an object" in error for error in errors))

    def test_manifest_reader_rejects_symlink(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "real-manifest.json"
            target.write_text(json.dumps({"manifest_version": 1, "datasets": []}), encoding="utf-8")
            alias = root / "manifest-link.json"
            alias.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "dataset manifest must not be a symlink"):
                _read_manifest(alias)

    def test_manifest_reader_rejects_mutation_during_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "manifest.json"
            original = json.dumps({"manifest_version": 1, "datasets": []})
            path.write_text(original, encoding="utf-8")
            import os
            real_fstat = os.fstat
            calls = 0

            def mutate_before_after_stat(descriptor):
                nonlocal calls
                calls += 1
                if calls == 2:
                    path.write_text(json.dumps({"manifest_version": 1, "datasets": [valid_record()]}), encoding="utf-8")
                return real_fstat(descriptor)

            with patch("datasets.validate_manifest.os.fstat", side_effect=mutate_before_after_stat):
                with self.assertRaisesRegex(ValueError, "dataset manifest changed while it was being read"):
                    _read_manifest(path)

    def test_empty_manifest_cannot_authorize_training(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / "manifest.json"
            corpus = root / "corpus.txt"
            corpus.write_text("synthetic fixture only", encoding="utf-8")
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": []}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "exactly one manifest record"):
                verify_training_corpus(manifest, "g09-candidate", corpus)

    def test_pending_candidate_cannot_authorize_training(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / "manifest.json"
            corpus = root / "corpus.txt"
            corpus.write_text("candidate data", encoding="utf-8")
            record = valid_record(
                id="g09-candidate",
                usage="train",
                split="train",
                review_status="pending",
                sha256=hashlib.sha256(corpus.read_bytes()).hexdigest(),
            )
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [record]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "manifest is invalid"):
                verify_training_corpus(manifest, "g09-candidate", corpus)



    def test_corpus_hash_verifier_rejects_mutation_during_hashing(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "corpus.txt"
            path.write_text("approved fixture bytes", encoding="utf-8")
            original_sha256 = hashlib.sha256
            calls = 0

            def mutate_before_second_pass(*args, **kwargs):
                nonlocal calls
                calls += 1
                if calls == 2:
                    path.write_bytes(path.read_bytes() + b"changed")
                return original_sha256(*args, **kwargs)

            with patch("datasets.validate_manifest.hashlib.sha256", side_effect=mutate_before_second_pass):
                with self.assertRaisesRegex(ValueError, "changed while its SHA-256 was being verified"):
                    _sha256_regular_file(path, "training corpus")

    def test_training_verifier_rejects_symlinked_corpus(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "real-corpus.txt"
            target.write_text("approved synthetic fixture", encoding="utf-8")
            alias = root / "corpus-link.txt"
            alias.symlink_to(target)
            manifest = root / "manifest.json"
            record = valid_record(
                id="approved-training-fixture",
                usage="train",
                split="train",
                review_status="approved",
                sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
            )
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [record]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "training corpus must not be a symlink"):
                verify_training_corpus(manifest, record["id"], alias)

    def test_evaluation_verifier_requires_approved_held_out_artifact(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "evaluation.txt"
            corpus.write_text("held-out synthetic fixture", encoding="utf-8")
            manifest = root / "manifest.json"
            record = valid_record(
                id="approved-evaluation-fixture",
                usage="evaluate",
                split="test",
                review_status="approved",
                sha256=hashlib.sha256(corpus.read_bytes()).hexdigest(),
            )
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [record]}), encoding="utf-8")
            verified = verify_evaluation_corpus(manifest, record["id"], corpus)
            self.assertEqual(verified["id"], record["id"])

    def test_evaluation_verifier_rejects_symlinked_corpus(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "real-evaluation.txt"
            target.write_text("held-out synthetic fixture", encoding="utf-8")
            alias = root / "evaluation-link.txt"
            alias.symlink_to(target)
            manifest = root / "manifest.json"
            record = valid_record(
                id="approved-evaluation-fixture",
                usage="evaluate",
                split="test",
                review_status="approved",
                sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
            )
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [record]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "evaluation corpus must not be a symlink"):
                verify_evaluation_corpus(manifest, record["id"], alias)

    def test_approved_training_requires_exact_artifact_hash(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / "manifest.json"
            corpus = root / "corpus.txt"
            corpus.write_text("actual corpus bytes", encoding="utf-8")
            record = valid_record(
                id="g09-approved-fixture",
                usage="train",
                split="train",
                review_status="approved",
                sha256="b" * 64,
            )
            manifest.write_text(json.dumps({"manifest_version": 1, "datasets": [record]}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                verify_training_corpus(manifest, "g09-approved-fixture", corpus)


if __name__ == "__main__":
    unittest.main()
