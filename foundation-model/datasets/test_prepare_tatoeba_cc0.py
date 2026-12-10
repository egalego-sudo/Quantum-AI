import hashlib
import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

# unittest discovery imports this file as datasets.test_... from the
# foundation-model directory, so expose the sibling importer explicitly.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import prepare_tatoeba_cc0 as importer
from prepare_tatoeba_cc0 import prepare, read_sentences


class TatoebaCc0PreparationTests(unittest.TestCase):
    def test_only_hindi_and_english_cc0_rows_are_retained(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sentences.tsv"
            source.write_text(
                "1\teng\tHello\t2026-01-01\n"
                "2\thin\tनमस्ते\t2026-01-01\n"
                "3\tfra\tBonjour\t2026-01-01\n",
                encoding="utf-8",
            )
            rows = read_sentences(source)
            self.assertEqual(set(rows), {"1", "2"})

    def test_duplicate_ids_are_rejected_even_if_first_row_is_other_language(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sentences.tsv"
            source.write_text("1\tfra\tBonjour\td\n1\teng\tOne\td\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate"):
                read_sentences(source)

    def test_malformed_rows_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sentences.tsv"
            source.write_text("1\teng\tmissing-date\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "expected 4"):
                read_sentences(source)

    def test_link_relationship_is_split_only_and_never_approved_as_parallel_pair(self):
        with tempfile.TemporaryDirectory() as tmp:
            sentences = Path(tmp) / "sentences.tsv"
            links = Path(tmp) / "links.tsv"
            output = Path(tmp) / "draft.jsonl"
            sentences.write_text(
                "10\teng\tHello\td\n11\thin\tनमस्ते\td\n",
                encoding="utf-8",
            )
            links.write_text("10\t11\n11\t10\n", encoding="utf-8")
            counts = prepare(sentences, links, output)
            records = [json.loads(line) for line in output.read_text(encoding="utf-8").splitlines()]
            self.assertEqual(counts["link_components_for_split_only"], 1)
            self.assertEqual(len({r["link_component_sha256"] for r in records}), 1)
            self.assertEqual(len({r["split"] for r in records}), 1)
            self.assertTrue(all(r["usage"] == "not_permitted" for r in records))
            self.assertTrue(all(r["review_status"] == "pending" for r in records))
            self.assertTrue(all(r["parallel_pair_eligible"] is False for r in records))
            self.assertTrue(all(r["license_pair_review_required"] is True for r in records))
            self.assertEqual(records[0]["source_artifacts"], counts["source_artifacts"])

    def test_source_artifact_hashes_are_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            sentences = Path(tmp) / "sentences_CC0.tsv"
            links = Path(tmp) / "links.tsv"
            output = Path(tmp) / "draft.jsonl"
            sentences.write_text("10\teng\tHello\td\n", encoding="utf-8")
            links.write_text("", encoding="utf-8")
            counts = prepare(sentences, links, output)
            self.assertEqual(counts["source_artifacts"]["sentences_cc0"]["sha256"],
                             hashlib.sha256(sentences.read_bytes()).hexdigest())
            self.assertEqual(counts["source_artifacts"]["links"]["sha256"],
                             hashlib.sha256(links.read_bytes()).hexdigest())

    def test_output_cannot_overwrite_source_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            sentences = Path(tmp) / "sentences.tsv"
            links = Path(tmp) / "links.tsv"
            sentences.write_text("10\teng\tHello\td\n", encoding="utf-8")
            links.write_text("", encoding="utf-8")
            original = sentences.read_bytes()
            with self.assertRaisesRegex(ValueError, "different from both source"):
                prepare(sentences, links, sentences)
            self.assertEqual(sentences.read_bytes(), original)

    def test_existing_output_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sentences = base / "sentences.tsv"
            links = base / "links.tsv"
            output = base / "draft.jsonl"
            sentences.write_text("10\teng\tHello\td\n", encoding="utf-8")
            links.write_text("", encoding="utf-8")
            output.write_text("keep existing bytes\n", encoding="utf-8")
            original = output.read_bytes()
            with self.assertRaises(FileExistsError):
                prepare(sentences, links, output)
            self.assertEqual(output.read_bytes(), original)

    def test_symlinked_inputs_and_output_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sentences = base / "sentences.tsv"
            links = base / "links.tsv"
            output = base / "draft.jsonl"
            sentences.write_text("10\teng\tHello\td\n", encoding="utf-8")
            links.write_text("", encoding="utf-8")
            input_alias = base / "sentences-link.tsv"
            input_alias.symlink_to(sentences)
            with self.assertRaisesRegex(ValueError, "input must not be a symlink"):
                prepare(input_alias, links, output)
            output_alias = base / "output-link.jsonl"
            output_alias.symlink_to(base / "outside.jsonl")
            with self.assertRaisesRegex(ValueError, "output must not be a symlink"):
                prepare(sentences, links, output_alias)


    def test_source_hash_is_bound_to_the_exact_parsed_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sentences = base / "sentences.tsv"
            links = base / "links.tsv"
            output = base / "draft.jsonl"
            original = "10\teng\tOriginal text\td\n"
            sentences.write_text(original, encoding="utf-8")
            links.write_text("", encoding="utf-8")
            original_hash = hashlib.sha256(original.encode("utf-8")).hexdigest()
            real_reader = importer._read_source_artifact

            def read_then_mutate(path, label):
                snapshot = real_reader(path, label)
                if path == sentences:
                    path.write_text("10\teng\tChanged after snapshot\td\n", encoding="utf-8")
                return snapshot

            with patch.object(importer, "_read_source_artifact", side_effect=read_then_mutate):
                counts = prepare(sentences, links, output)

            record = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(record["text"], "Original text")
            self.assertEqual(
                counts["source_artifacts"]["sentences_cc0"]["sha256"],
                original_hash,
            )
            self.assertNotEqual(record["text"], "Changed after snapshot")

    def test_public_read_helpers_reject_symlinked_inputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sentences = base / "sentences.tsv"
            links = base / "links.tsv"
            sentences.write_text("10\\teng\\tHello\\td\\n", encoding="utf-8")
            links.write_text("10\\t11\\n", encoding="utf-8")
            sentence_alias = base / "sentences-link.tsv"
            links_alias = base / "links-link.tsv"
            sentence_alias.symlink_to(sentences)
            links_alias.symlink_to(links)
            with self.assertRaises(OSError):
                read_sentences(sentence_alias)
            with self.assertRaises(OSError):
                importer.read_components(links_alias, {"10", "11"})

    def test_source_snapshot_reader_rejects_symlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            source = base / "source.tsv"
            alias = base / "alias.tsv"
            source.write_text("10\teng\tHello\td\n", encoding="utf-8")
            alias.symlink_to(source)
            with self.assertRaises(OSError):
                importer._read_source_artifact(alias, "CC0 sentences")

    def test_source_snapshot_reader_rejects_mutation_during_read(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "source.tsv"
            source.write_text("10\teng\tHello\td\n", encoding="utf-8")
            real_fdopen = importer.os.fdopen

            class MutatingReader:
                def __init__(self, handle):
                    self.handle = handle

                def __enter__(self):
                    return self

                def __exit__(self, *args):
                    self.handle.close()

                def fileno(self):
                    return self.handle.fileno()

                def read(self, size=-1):
                    chunk = self.handle.read(size)
                    if chunk:
                        source.write_text(
                            "10\teng\tChanged while reading\td\n",
                            encoding="utf-8",
                        )
                    return chunk

            def fdopen_with_mutation(descriptor, mode):
                handle = real_fdopen(descriptor, mode)
                return MutatingReader(handle) if mode == "rb" else handle

            with patch.object(importer.os, "fdopen", side_effect=fdopen_with_mutation):
                with self.assertRaisesRegex(ValueError, "changed while being read"):
                    importer._read_source_artifact(source, "CC0 sentences")

    def test_non_cc0_link_target_is_not_included(self):
        with tempfile.TemporaryDirectory() as tmp:
            sentences = Path(tmp) / "sentences.tsv"
            links = Path(tmp) / "links.tsv"
            output = Path(tmp) / "draft.jsonl"
            sentences.write_text("10\teng\tHello\td\n", encoding="utf-8")
            links.write_text("10\t99\n", encoding="utf-8")
            counts = prepare(sentences, links, output)
            self.assertEqual(counts["sentences"], 1)
            self.assertEqual(counts["link_components_for_split_only"], 0)
            record = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(record["source_sentence_ids"], ["10"])


if __name__ == "__main__":
    unittest.main()
