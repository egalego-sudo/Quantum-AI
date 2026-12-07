import json
import sys
import tempfile
import unittest
from pathlib import Path

# unittest discovery imports this file as datasets.test_... from the
# foundation-model directory, so expose the sibling importer explicitly.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_tatoeba_cc0 import prepare, read_sentences, read_components, split_for_group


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

    def test_duplicate_ids_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sentences.tsv"
            source.write_text("1\teng\tOne\td\n1\thin\tएक\td\n", encoding="utf-8")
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
            self.assertTrue(all(r["review_status"] == "pending" for r in records))\n            self.assertTrue(all(r["parallel_pair_eligible"] is False for r in records))\n            self.assertTrue(all(r["license_pair_review_required"] is True for r in records))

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
