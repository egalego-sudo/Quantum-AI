"""Tests for the audit-only NVIDIA Indic Parquet shard inspector."""
import hashlib
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

try:
    from . import audit_nemotron_indic_shard as auditor
    from .audit_nemotron_indic_shard import REVISION_RE, audit_parquet, summarize_rows
except ImportError:
    import audit_nemotron_indic_shard as auditor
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


    def _write_parquet_fixture(self, path: Path):
        import pyarrow as pa
        import pyarrow.parquet as pq

        pq.write_table(pa.Table.from_pylist([row()]), path)

    def test_audit_hash_matches_the_parquet_file_that_was_inspected(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "hi-shard.parquet"
            self._write_parquet_fixture(path)
            report = audit_parquet(path, "a" * 40, "hi-Deva-IN")
            self.assertEqual(report["artifact_sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual(report["artifact_size_bytes"], path.stat().st_size)
            self.assertEqual(report["rows"], 1)
            self.assertEqual(report["status"], "AUDIT_ONLY_NOT_APPROVED")

    def test_audit_refuses_file_mutated_during_row_inspection(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "hi-shard.parquet"
            self._write_parquet_fixture(path)
            original = auditor.summarize_rows

            def mutate_after_read(rows, expected_config):
                summary = original(rows, expected_config)
                with path.open("ab") as changed:
                    changed.write(b"concurrent mutation")
                return summary

            with patch.object(auditor, "summarize_rows", side_effect=mutate_after_read):
                with self.assertRaisesRegex(ValueError, "changed while it was being audited"):
                    audit_parquet(path, "a" * 40, "hi-Deva-IN")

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
