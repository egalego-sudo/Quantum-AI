import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

try:
    import pyarrow as pa
    import pyarrow.parquet as pq
except ImportError:
    pa = pq = None

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
from datasets.prepare_parquet import prepare_parquet


@unittest.skipIf(pa is None, "pyarrow is required for Parquet ingestion tests")
class PrepareParquetTests(unittest.TestCase):
    def _source(self, root: Path, rows=None, column="text"):
        source = root / "source.parquet"
        if rows is None:
            rows = [f"document {index} नमस्ते" for index in range(80)]
            rows += [rows[0], "", None]
        pq.write_table(pa.table({column: rows}), source, row_group_size=9)
        return source

    def _run(self, root: Path, seed=17, rows=None):
        source = self._source(root, rows)
        train, validation, manifest = root / "train.txt", root / "validation.txt", root / "manifest.json"
        report = prepare_parquet(
            source, train, validation, manifest, "sample",
            "https://example.org/dataset-card", "CC-BY-4.0",
            "https://creativecommons.org/licenses/by/4.0/", ["hi", "en"],
            validation_fraction=0.2, seed=seed, batch_size=7,
            source_revision="0123456789abcdef0123456789abcdef01234567",
            source_files=["train-00000.parquet"],
        )
        return report, train, validation, manifest

    def test_streams_deduplicates_and_writes_pending_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            report, train, validation, manifest_path = self._run(Path(directory))
            train_docs = set(train.read_text(encoding="utf-8").splitlines())
            validation_docs = set(validation.read_text(encoding="utf-8").splitlines())
            self.assertFalse(train_docs & validation_docs)
            self.assertEqual(len(train_docs) + len(validation_docs), 80)
            self.assertEqual(report["duplicate_documents_removed"], 1)
            self.assertEqual(report["blank_rows_removed"], 2)
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual([item["split"] for item in manifest["datasets"]], ["train", "validation"])
            self.assertTrue(all(item["usage"] == "not_permitted" for item in manifest["datasets"]))
            self.assertTrue(all(item["review_status"] == "pending" for item in manifest["datasets"]))
            self.assertEqual(report["approval_status"].split(":")[0], "NOT APPROVED")
            self.assertEqual(report["unique_documents"], 80)
            self.assertTrue(all(item["source_revision"] == "0123456789abcdef0123456789abcdef01234567" for item in manifest["datasets"]))
            self.assertTrue(all(item["source_files"] == ["train-00000.parquet"] for item in manifest["datasets"]))
            self.assertTrue(all(item["source_sha256"] == report["source_sha256"] for item in manifest["datasets"]))

    def test_split_is_deterministic_across_batch_sizes(self):
        with tempfile.TemporaryDirectory() as first, tempfile.TemporaryDirectory() as second:
            source_a = self._source(Path(first))
            source_b = self._source(Path(second))
            outputs_a = [Path(first) / name for name in ("train.txt", "validation.txt", "manifest.json")]
            outputs_b = [Path(second) / name for name in ("train.txt", "validation.txt", "manifest.json")]
            common = (
                "sample", "https://example.org/data", "CC0-1.0",
                "https://example.org/license", ["en"],
            )
            prepare_parquet(source_a, *outputs_a, *common, seed=5, batch_size=3)
            prepare_parquet(source_b, *outputs_b, *common, seed=5, batch_size=19)
            self.assertEqual(outputs_a[0].read_bytes(), outputs_b[0].read_bytes())
            self.assertEqual(outputs_a[1].read_bytes(), outputs_b[1].read_bytes())

    def test_temporary_disk_dedup_index_is_removed(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            created = []
            real_mkstemp = tempfile.mkstemp

            def track_dedup_file(*args, **kwargs):
                result = real_mkstemp(*args, **kwargs)
                if kwargs.get("prefix") == "quantum-corpus-dedup-":
                    created.append(Path(result[1]))
                return result

            with patch("datasets.prepare_parquet.tempfile.mkstemp", side_effect=track_dedup_file):
                self._run(root)
            self.assertEqual(len(created), 1)
            self.assertFalse(created[0].exists())

    def test_rejects_missing_text_column(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = self._source(root, ["one", "two"], column="body")
            with self.assertRaisesRegex(ValueError, "missing"):
                prepare_parquet(
                    source, root / "train", root / "validation", root / "manifest",
                    "sample", "https://example.org/data", "CC0",
                    "https://example.org/license", ["en"], text_column="text",
                )

    def test_rejects_row_limit_and_non_string_rows(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = self._source(root, ["one", "two", "three"])
            with self.assertRaisesRegex(ValueError, "row count"):
                prepare_parquet(
                    source, root / "train", root / "validation", root / "manifest",
                    "sample", "https://example.org/data", "CC0",
                    "https://example.org/license", ["en"], max_documents=2,
                )
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = self._source(root, [11, 42, 37])
            with self.assertRaisesRegex(ValueError, "not a string"):
                prepare_parquet(
                    source, root / "train", root / "validation", root / "manifest",
                    "sample", "https://example.org/data", "CC0",
                    "https://example.org/license", ["en"],
                )

    def test_rejects_identical_paths_and_non_https_source(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = self._source(root)
            with self.assertRaisesRegex(ValueError, "distinct"):
                prepare_parquet(
                    source, root / "same", root / "same", root / "manifest",
                    "sample", "https://example.org/data", "CC0",
                    "https://example.org/license", ["en"],
                )
            with self.assertRaisesRegex(ValueError, "HTTPS"):
                prepare_parquet(
                    source, root / "train", root / "validation", root / "manifest",
                    "sample", "http://example.org/data", "CC0",
                    "https://example.org/license", ["en"],
                )


if __name__ == "__main__":
    unittest.main()
