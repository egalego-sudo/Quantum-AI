"""Tests for the audit-only Common Voice Hindi ASR subset inspector."""
from __future__ import annotations

import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from datasets import audit_common_voice_asr_subset as auditor
from datasets.audit_common_voice_asr_subset import audit, write_report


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
                "file_name\ttext\tclient_id\ntrain.mp3\tनमस्ते दुनिया\t\n",
                encoding="utf-8",
            )
            (root / "test" / "metadata.tsv").write_text(
                "file_name\ttext\tclient_id\ntest.mp3\tनमस्ते दुनिया\t\n",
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


    def test_existing_audit_report_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "report.json"
            sentinel = b"preserve this report"
            output.write_bytes(sentinel)
            with self.assertRaises(FileExistsError):
                write_report(output, {"status": "AUDIT_ONLY_NOT_APPROVED"})
            self.assertEqual(output.read_bytes(), sentinel)

    def test_metadata_snapshot_rejects_mutation_during_read(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            path = root / "train" / "metadata.tsv"
            real_reader = auditor.csv.DictReader

            class MutatingReader:
                def __init__(self, handle, *args, **kwargs):
                    self.reader = real_reader(handle, *args, **kwargs)
                    self.fieldnames = self.reader.fieldnames

                def __iter__(self):
                    for row in self.reader:
                        yield row
                        path.write_text(
                            "file_name\ttext\ntrain.mp3\tchanged\n",
                            encoding="utf-8",
                        )

            with patch.object(auditor.csv, "DictReader", MutatingReader):
                with self.assertRaisesRegex(ValueError, "metadata changed while being audited"):
                    auditor._read_metadata(path)

    def test_rejects_non_immutable_revision(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            with self.assertRaisesRegex(ValueError, "full 40-character"):
                audit(root, "main", "metadata.tsv", "metadata.tsv")


    def test_rejects_symlinked_root_metadata_clips_and_audio(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            real_root = self._fixture(base / "real-root")
            root_link = base / "root-link"
            root_link.symlink_to(real_root, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "snapshot root must not be a symlink"):
                audit(root_link, REVISION, "metadata.tsv", "metadata.tsv")

        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            metadata = root / "train" / "metadata.tsv"
            target = root / "train" / "metadata-target.tsv"
            metadata.rename(target)
            metadata.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "metadata file must not be a symlink"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")

        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            clips = root / "train" / "clips"
            audio = clips / "train.mp3"
            target = clips / "target.mp3"
            audio.rename(target)
            audio.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "audio clip must not be a symlink"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")


        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = self._fixture(base / "snapshot")
            split = root / "train"
            moved = root / "train-real"
            split.rename(moved)
            split.symlink_to(moved, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "split directory must be a real directory"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")

        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = self._fixture(base / "snapshot")
            clips = root / "train" / "clips"
            moved = root / "train" / "clips-real"
            clips.rename(moved)
            clips.symlink_to(moved, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "clips directory must be a real directory"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")


    def test_rejects_metadata_filename_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            outside = Path(temp) / "outside.tsv"
            outside.write_text("file_name\ttext\nclip.mp3\tनमस्ते\n", encoding="utf-8")
            for metadata_name in ("../outside.tsv", str(outside), "nested\\\\metadata.tsv"):
                with self.subTest(metadata_name=metadata_name):
                    with self.assertRaisesRegex(ValueError, "single filename"):
                        audit(root, REVISION, metadata_name, "metadata.tsv")

    def test_rejects_symlinked_clips_directory_even_when_metadata_is_empty(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = self._fixture(base / "snapshot")
            (root / "train" / "metadata.tsv").write_text(
                "file_name\ttext\n", encoding="utf-8"
            )
            clips = root / "train" / "clips"
            moved = root / "train" / "clips-real"
            clips.rename(moved)
            clips.symlink_to(moved, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "clips directory must be a real directory"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            (root / "train" / "metadata.tsv").write_text(
                "file_name\ttext\n../secret.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "unsafe clip path"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")

    def test_rejects_windows_style_backslash_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = self._fixture(Path(temp))
            (root / "train" / "metadata.tsv").write_text(
                "file_name\ttext\nclips\\\\..\\\\secret.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "unsafe clip path"):
                audit(root, REVISION, "metadata.tsv", "metadata.tsv")


if __name__ == "__main__":
    unittest.main()
