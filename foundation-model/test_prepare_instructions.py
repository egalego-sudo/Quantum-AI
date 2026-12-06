import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_instructions import prepare_instructions


class InstructionPreparationTests(unittest.TestCase):
    def test_formats_and_deduplicates_without_approving(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "source.jsonl"
            output = root / "corpus.txt"
            manifest = root / "manifest.json"
            row = json.dumps({"prompt": "नमस्ते", "response": "नमस्ते!"}, ensure_ascii=False)
            source.write_text(row + "\n" + row + "\n", encoding="utf-8")
            report = prepare_instructions(
                source, output, manifest, "reviewed-v1",
                "https://example.org/card", "CC-BY-4.0",
                "https://creativecommons.org/licenses/by/4.0/", ["hi"],
            )
            self.assertEqual(report["examples"], 1)
            self.assertEqual(report["duplicates_removed"], 1)
            self.assertIn("### Instruction\nनमस्ते\n\n### Response\nनमस्ते!", output.read_text())
            record = json.loads(manifest.read_text())["datasets"][0]
            self.assertEqual(record["usage"], "not_permitted")
            self.assertEqual(record["review_status"], "pending")

    def test_rejects_extra_fields_and_invalid_urls(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "source.jsonl"
            source.write_text(json.dumps({"prompt": "x", "response": "y", "secret": "z"}) + "\n")
            args = (source, root / "out.txt", root / "manifest.json", "id",
                    "https://example.org/card", "license",
                    "https://example.org/license", ["en"])
            with self.assertRaises(ValueError):
                prepare_instructions(*args)
            source.write_text(json.dumps({"prompt": "x", "response": "y"}) + "\n")
            with self.assertRaises(ValueError):
                prepare_instructions(source, root / "out.txt", root / "manifest.json",
                    "id", "http://example.org/card", "license",
                    "https://example.org/license", ["en"])


if __name__ == "__main__":
    unittest.main()
