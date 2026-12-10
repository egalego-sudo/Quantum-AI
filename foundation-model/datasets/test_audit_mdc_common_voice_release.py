"""Tests for the audit-only official Mozilla Data Collective Common Voice auditor."""
from __future__ import annotations

import hashlib
import json
import tempfile
import tarfile
import unittest
from unittest.mock import patch
from pathlib import Path

from datasets import audit_mdc_common_voice_release as auditor
from datasets.audit_mdc_common_voice_release import audit, write_report


class MdcCommonVoiceAuditTests(unittest.TestCase):
    def _fixture(self, root: Path, *, overlap: bool = False, blank_speaker: bool = False):
        clips = root / "clips"
        clips.mkdir(parents=True)
        for split in ("train", "dev", "test"):
            (clips / f"{split}.mp3").write_bytes(f"{split}-audio".encode())
            speaker = "shared" if overlap else f"speaker-{split}"
            if blank_speaker:
                speaker = ""
            (root / f"{split}.tsv").write_text(
                "client_id\tpath\tsentence\n"
                f"{speaker}\t{split}.mp3\tनमस्ते दुनिया\n",
                encoding="utf-8",
            )
        archive = root.parent / "official.tar.gz"
        self._repack(root, archive)
        return archive

    def _repack(self, root: Path, archive: Path) -> None:
        with tarfile.open(archive, "w:gz") as output:
            for path in sorted(root.rglob("*")):
                if path.is_file() and not path.is_symlink():
                    output.add(path, arcname=f"release/hi/{path.relative_to(root).as_posix()}")

    def test_hashes_archive_and_each_split_without_approving(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            report = audit(archive, root, "dataset-id-123", "27.0")
            self.assertEqual(report["status"], "AUDIT_ONLY_NOT_APPROVED")
            self.assertFalse(report["training_permitted"])
            self.assertFalse(report["evaluation_permitted"])
            self.assertEqual(report["speaker_leakage_check"], "no_overlap_in_supplied_client_ids")
            self.assertEqual(len(report["archive"]["computed_sha256"]), 64)
            self.assertEqual(
                report["archive_to_extracted_tree_binding"]["status"],
                "VERIFIED_FOR_AUDITED_FILES",
            )
            self.assertEqual(
                report["archive_to_extracted_tree_binding"]["verified_metadata_and_audio_files"],
                6,
            )
            self.assertEqual(
                report["archive_to_extracted_tree_binding"]["archive_root"],
                "release/hi",
            )
            self.assertEqual(len(report["splits"]), 3)
            self.assertEqual(report["splits"][0]["matched_nonempty_audio"], 1)

    def test_rejects_extracted_audio_that_does_not_match_source_archive(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            (root / "clips" / "train.mp3").write_bytes(b"tampered extracted audio")
            with self.assertRaisesRegex(ValueError, "does not match source archive member"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_rejects_malformed_tar_archive_with_clear_error(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            archive.write_bytes(b"not a tar archive")
            with self.assertRaisesRegex(ValueError, "cannot safely read source archive"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_rejects_archive_mutation_after_tar_streaming(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            real_open = auditor.tarfile.open

            def mutate_after_stream(*args, **kwargs):
                tar = real_open(*args, **kwargs)

                class MutatingTarContext:
                    def __enter__(self):
                        self.inner = tar.__enter__()
                        return self.inner

                    def __exit__(self, exc_type, exc, traceback):
                        result = tar.__exit__(exc_type, exc, traceback)
                        archive.write_bytes(archive.read_bytes() + b"mutation")
                        return result

                return MutatingTarContext()

            with patch.object(auditor.tarfile, "open", side_effect=mutate_after_stream):
                with self.assertRaisesRegex(ValueError, "source archive changed while it was being audited"):
                    audit(archive, root, "dataset-id-123", "27.0")

    def test_checks_supplied_official_archive_checksum(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            expected = hashlib.sha256(archive.read_bytes()).hexdigest()
            report = audit(archive, root, "dataset-id-123", "27.0", expected_sha256=expected)
            self.assertTrue(report["archive"]["official_checksum_verified"])
            with self.assertRaisesRegex(ValueError, "does not match"):
                audit(archive, root, "dataset-id-123", "27.0", expected_sha256="0" * 64)

    def test_detects_speaker_overlap_across_all_three_splits(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root, overlap=True)
            report = audit(archive, root, "dataset-id-123", "27.0")
            self.assertEqual(report["speaker_leakage_check"], "overlap_found")
            self.assertEqual(report["speaker_overlap_count"], 3)
            self.assertNotIn("shared", json.dumps(report))
            self.assertEqual(
                report["speaker_overlap_examples"],
                [
                    {"left_split": "train", "right_split": "dev"},
                    {"left_split": "train", "right_split": "test"},
                    {"left_split": "dev", "right_split": "test"},
                ],
            )

    def test_duplicate_path_rows_still_contribute_to_speaker_leakage_check(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            (root / "train.tsv").write_text(
                "client_id\tpath\tsentence\n"
                "speaker-train\ttrain.mp3\tमूल पंक्ति\n"
                "speaker-leak\ttrain.mp3\tदोहराया पथ\n",
                encoding="utf-8",
            )
            (root / "dev.tsv").write_text(
                "client_id\tpath\tsentence\n"
                "speaker-leak\tdev.mp3\tनमस्ते दुनिया\n",
                encoding="utf-8",
            )
            self._repack(root, archive)
            report = audit(archive, root, "dataset-id-123", "27.0")
            self.assertEqual(report["splits"][0]["duplicate_path_count"], 1)
            self.assertEqual(report["speaker_leakage_check"], "overlap_found")
            self.assertEqual(report["speaker_overlap_count"], 1)
            self.assertEqual(
                report["speaker_overlap_examples"],
                [{"left_split": "train", "right_split": "dev"}],
            )
            self.assertNotIn("speaker-leak", json.dumps(report))

    def test_missing_speaker_ids_are_not_reported_as_clean(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root, blank_speaker=True)
            report = audit(archive, root, "dataset-id-123", "27.0")
            self.assertEqual(report["speaker_leakage_check"], "not_assessable_some_client_ids_missing")

    def test_detects_missing_audio_duplicate_paths_and_blank_transcript(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            (root / "train.tsv").write_text(
                "client_id\tpath\tsentence\n"
                "speaker-a\tmissing.mp3\t\n"
                "speaker-b\tmissing.mp3\tदोहराव\n",
                encoding="utf-8",
            )
            self._repack(root, archive)
            report = audit(archive, root, "dataset-id-123", "27.0")
            train = report["splits"][0]
            self.assertEqual(train["missing_audio_count"], 1)
            self.assertEqual(train["duplicate_path_count"], 1)
            self.assertEqual(train["blank_transcript_rows"], 1)
            self.assertTrue(report["structural_errors"])



    def test_rejects_symlinked_clips_directory_with_empty_metadata(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            for split in ("train", "dev", "test"):
                (root / f"{split}.tsv").write_text(
                    "client_id\tpath\tsentence\n", encoding="utf-8"
                )
            clips = root / "clips"
            moved = root / "clips-real"
            clips.rename(moved)
            clips.symlink_to(moved, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "must contain clips"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_empty_clip_hash_rejects_mutation_during_read(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "clips").mkdir()
            clip = root / "clips" / "empty.mp3"
            clip.write_bytes(b"")
            real_fstat = auditor.os.fstat
            mutated = False

            def fstat_with_mutation(descriptor):
                nonlocal mutated
                result = real_fstat(descriptor)
                if not mutated:
                    mutated = True
                    clip.write_bytes(b"changed after initial stat")
                return result

            with patch.object(auditor.os, "fstat", side_effect=fstat_with_mutation):
                with self.assertRaisesRegex(ValueError, "changed while it was being audited"):
                    auditor._hash_clip(root, "empty.mp3")

    def test_clip_hash_rejects_mutation_during_read(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "clips").mkdir()
            clip = root / "clips" / "sample.mp3"
            clip.write_bytes(b"original audio bytes")
            original_sha256 = hashlib.sha256

            class MutatingDigest:
                def __init__(self):
                    self._digest = original_sha256()
                    self._mutated = False

                def update(self, chunk):
                    self._digest.update(chunk)
                    # Mutate once only. Rewriting on every digest update would
                    # continually grow the file while the auditor reads it,
                    # making this regression test itself non-terminating.
                    if not self._mutated:
                        self._mutated = True
                        clip.write_bytes(clip.read_bytes() + b"changed")

                def hexdigest(self):
                    return self._digest.hexdigest()

            with patch.object(auditor.hashlib, "sha256", side_effect=MutatingDigest):
                with self.assertRaisesRegex(ValueError, "changed while it was being audited"):
                    auditor._hash_clip(root, "sample.mp3")

    def test_existing_audit_report_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "report.json"
            sentinel = b"preserve this report"
            output.write_bytes(sentinel)
            with self.assertRaises(FileExistsError):
                write_report(output, {"status": "AUDIT_ONLY_NOT_APPROVED"})
            self.assertEqual(output.read_bytes(), sentinel)

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            (root / "train.tsv").write_text(
                "client_id\tpath\tsentence\nspeaker\t../secret.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "unsafe clip path"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_rejects_symlinked_archive(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            alias = base / "archive-link.tar.gz"
            alias.symlink_to(archive)
            with self.assertRaisesRegex(ValueError, "archive must not be a symlink"):
                audit(alias, root, "dataset-id-123", "27.0")

    def test_rejects_symlinked_clip(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            outside = base / "outside.mp3"
            outside.write_bytes(b"outside")
            (root / "clips" / "train.mp3").unlink()
            (root / "clips" / "train.mp3").symlink_to(outside)
            with self.assertRaisesRegex(ValueError, "must not be a symlink"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_rejects_symlinked_split_metadata(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            outside = base / "outside.tsv"
            outside.write_text("client_id\tpath\tsentence\n", encoding="utf-8")
            (root / "train.tsv").unlink()
            (root / "train.tsv").symlink_to(outside)
            with self.assertRaisesRegex(ValueError, "must not be a symlink"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_rejects_symlinked_locale_root(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            real_root = base / "real-hi"
            real_root.mkdir()
            archive = self._fixture(real_root)
            alias = base / "hi-link"
            alias.symlink_to(real_root, target_is_directory=True)
            with self.assertRaisesRegex(ValueError, "locale root must not be a symlink"):
                audit(archive, alias, "dataset-id-123", "27.0")

    def test_requires_exact_source_identity_and_hindi_locale(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            with self.assertRaisesRegex(ValueError, "dataset ID"):
                audit(archive, root, "", "27.0")
            with self.assertRaisesRegex(ValueError, "restricted to locale hi"):
                audit(archive, root, "dataset-id-123", "27.0", locale="en")

    def test_rejects_windows_style_backslash_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "hi"
            root.mkdir()
            archive = self._fixture(root)
            (root / "train.tsv").write_text(
                "client_id\tpath\tsentence\n"
                "speaker\tclips\\\\..\\\\outside.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            self._repack(root, archive)
            with self.assertRaisesRegex(ValueError, "unsafe clip path"):
                audit(archive, root, "dataset-id-123", "27.0")

    def test_metadata_snapshot_rejects_mutation_during_read(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            metadata = root / "train.tsv"
            metadata.write_text(
                "client_id\tpath\tsentence\nspeaker\tclip.mp3\tनमस्ते\n",
                encoding="utf-8",
            )
            real_fdopen = auditor.os.fdopen

            class MutatingReader:
                def __init__(self, handle):
                    self.handle = handle
                    self.mutated = False

                def __enter__(self):
                    return self

                def __exit__(self, *args):
                    self.handle.close()

                def fileno(self):
                    return self.handle.fileno()

                def read(self, size=-1):
                    chunk = self.handle.read(size)
                    if chunk and not self.mutated:
                        self.mutated = True
                        metadata.write_text(
                            "client_id\tpath\tsentence\nspeaker\tother.mp3\tबदला\n",
                            encoding="utf-8",
                        )
                    return chunk

            def fdopen_with_mutation(descriptor, mode):
                handle = real_fdopen(descriptor, mode)
                return MutatingReader(handle) if mode == "rb" else handle

            with patch.object(auditor.os, "fdopen", side_effect=fdopen_with_mutation):
                with self.assertRaisesRegex(ValueError, "changed while being audited"):
                    auditor._read_regular_metadata(metadata)


if __name__ == "__main__":
    unittest.main()
