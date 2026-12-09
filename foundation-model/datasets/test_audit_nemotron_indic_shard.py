"""Tests for the audit-only NVIDIA Indic Parquet shard inspector."""
import tempfile
import unittest
from pathlib import Path

try:
    from .audit_nemotron_indic_shard import REVISION_RE, audit_parquet, summarize_rows
except ImportError:
    from audit_nemotron_indic_shard import REVISION_RE, audit_parquet, summarize_rows


def row(**overrides):
    value = {
        "uuid": "row-0001",
        "text": "नमूना वाक्य",
        "language_code": "hi-Deva-IN",
        "source_text": "Sample source sentence",
        "metadata": '{"models_used":["Qwen3-30B-A3B"]}',
        "_source_repo": "nvidia/Nemotron-Pretraining-Specialized-v1.1",
        "_source_config": "train",
        "_subset_key": "example",
        "_tier": "verified",
        "_source_file": "source.parquet",
        "license": "cc-by-4.0",
        "source_uuid": "source-row-1",
    }
    value.update(overrides)
    return value


class NemotronIndicAuditTests(unittest.TestCase):
    def test_revision_requires_full_immutable_commit_sha(self):
        self.assertTrue(REVISION_RE.fullmatch("a" * 40))
        self.assertFalse(REVISION_RE.fullmatch("main"))
        self.assertFalse(REVISION_RE.fullmatch("A" * 40))
        self.assertFalse(REVISION_RE.fullmatch("a" * 39))

    def test_report_counts_provenance_and_models_without_approving_training(self):
        report = summarize_rows([row(), row()], "hi-Deva-IN")
        self.assertEqual(report["rows"], 2)
        self.assertEqual(report["license_counts"], {"cc-by-4.0": 2})
        self.assertEqual(report["source_repo_counts"], {
            "nvidia/Nemotron-Pretraining-Specialized-v1.1": 2
        })
        self.assertEqual(report["models_used_counts"], {"Qwen3-30B-A3B": 2})
        self.assertTrue(report["candidate_only"])
        self.assertFalse(report["training_permitted"])

    def test_mixed_or_missing_license_and_source_are_visible(self):
        report = summarize_rows([
            row(license="cc-by-sa-4.0"),
            row(license=None, _source_repo=None),
        ], "hi-Deva-IN")
        self.assertEqual(report["license_counts"]["cc-by-sa-4.0"], 1)
        self.assertEqual(report["license_counts"]["<missing>"], 1)
        self.assertEqual(report["source_repo_counts"]["<missing>"], 1)
        self.assertEqual(report["missing_required_fields"]["license"], 1)
        self.assertEqual(report["missing_required_fields"]["_source_repo"], 1)


    def test_rejects_symlinked_parquet_artifact_before_reading(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            target = root / "target.parquet"
            target.write_bytes(b"not-parquet")
            link = root / "linked.parquet"
            link.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "must not be a symlink"):
                audit_parquet(link, "a" * 40, "hi-Deva-IN")

    def test_rejects_non_regular_parquet_path_before_reading(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            with self.assertRaisesRegex(ValueError, "regular file"):
                audit_parquet(root, "a" * 40, "hi-Deva-IN")

    def test_wrong_language_and_empty_target_and_source_text_are_counted(self):
        report = summarize_rows([
            row(language_code="hi-Latn-IN"),
            row(text="  ", source_text=" "),
        ], "hi-Deva-IN")
        self.assertEqual(report["invalid_config_rows"], 1)
        self.assertEqual(report["empty_target_text_rows"], 1)
        self.assertEqual(report["empty_source_text_rows"], 1)


if __name__ == "__main__":
    unittest.main()
