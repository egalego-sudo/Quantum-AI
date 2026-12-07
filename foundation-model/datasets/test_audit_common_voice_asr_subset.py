"""Tests for the audit-only Common Voice Hindi ASR subset inspector."""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from datasets.audit_common_voice_asr_subset import audit


REVISION = "0123456789abcdef0123456789abcdef01234567"


class CommonVoiceAsrAuditTests(unittest.TestCase):
    def _fixture(self, root: Path, *, speaker_ids: bool = False):
        for split in ("train", "test"):
            clips = root / split / "clips"
            clips.mkdir(parents=True)
            (clips / f"{split}.mp3").write_bytes((split + "-audio").encode())
            header = "file_name\ttext" + ("\tclient_id" if speaker_ids else "") + "\n"
            row = f"{split}.mp3\tनमस्ते दुनिया" + (f"\tspeaker-{split}" if speaker_ids else "") + "\n"
            (root / split / "metadata.tsv").write_text(header + row, encoding="utf-8")
        return root

    def test_hashes_files_and_never_approves_dataset(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            report = audit(root, REVISION, "metadata.tsv", "metadata.tsv")
            self.assertEqual(report["status"], "AUDIT_ONLY_NOT_APPROVED")
            self.assertFalse(report["training_permitted"])
            self.assertFalse(report["evaluation_permitted"])
            self.assertEqual(report["train"]["matched_nonempty_audio"], 1)
            self.assertEqual(len(report["train"]["file_hashes"][0]["sha256"]), 64)
            self.assertEqual(report["speaker_leakage_check"], "not_assessable_client_id_column_missing")

    def test_detects_speaker_overlap_when_ids_are_available(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp), speaker_ids=True)
            (root / "test" / "metadata.tsv").write_text(
                "file_name\ttext\tclient_id\ntest.mp3\tनमस्ते दुनिया\tspeaker-train\n",
                encoding="utf-8",
            )
            report = audit(root, REVISION, "metadata.tsv", "metadata.tsv")
            self.assertEqual(report["speaker_leakage_check"], "overlap_found")
            self.assertEqual(report["train_test_speaker_overlap_count"], 1)
            self.assertIn("speaker IDs overlap across train/test", report["structural_errors"])

    def test_detects_missing_audio_and_unreferenced_clips(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            (root / "train" / "metadata.tsv").write_text(
                "file_name\ttext\nmissing.mp3\tगायब क्लिप\n",
                encoding="utf-8",
            )
            (root / "train" / "clips" / "train.mp3").unlink()
            (root / "train" / "clips" / "orphan.mp3").write_bytes(b"orphan")
            report = audit(root, REVISION, "metadata.tsv", "metadata.tsv")
            self.assertEqual(report["train"]["metadata_paths_without_audio_count"], 1)
            self.assertEqual(report["train"]["unreferenced_mp3_count"], 1)
            self.assertTrue(report["structural_errors"])

    def test_does_not_claim_clean_speaker_split_when_ids_are_blank(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp), speaker_ids=True)
            (root / "train" / "metadata.tsv").write_text(
                "file_name\\ttext\\tclient_id\\ntrain.mp3\\tनमस्ते दुनिया\\t\\n",
                encoding="utf-8",
            )
            (root / "test" / "metadata.tsv").write_text(
                "file_name\\ttext\\tclient_id\\ntest.mp3\\tनमस्ते दुनिया\\t\\n",
                encoding="utf-8",
            )
            report = audit(root, REVISION, "metadata.tsv", "metadata.tsv")
            self.assertEqual(
                report["speaker_leakage_check"],
                "not_assessable_client_ids_empty_in_one_or_both_splits",
            )

    def test_csv_named_test_metadata_is_read_as_tsv(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            (root / "test" / "metadata.tsv").rename(root / "test" / "metadata.csv")
            report = audit(root, REVISION, "metadata.tsv", "metadata.csv")
            self.assertEqual(report["test"]["matched_nonempty_audio"], 1)
            self.assertFalse(report["test"]["blank_transcript_rows"])

    def test_rejects_non_immutable_revision(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            with self.assertRaisesRegex(ValueError, "full 40-character"):
                audit(root, "main", "metadata.tsv", "metadata.tsv")

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            (root / "train" / "metadata.tsv").write_text(
                "file_name\ttext\n../secret.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "unsafe clip path"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")


if __name__ == "__main__":
    unittest.main()
