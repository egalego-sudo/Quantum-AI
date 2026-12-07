import json
import tempfile
import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_reasoning_benchmark import validate_benchmark


class BilingualBenchmarkValidationTests(unittest.TestCase):
    def _write(self, root: Path, tasks):
        path = root / "benchmark.jsonl"
        path.write_text(
            "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in tasks),
            encoding="utf-8",
        )
        return path

    def test_accepts_balanced_bilingual_fixture(self):
        tasks = [
            {"id": "hi-1", "category": "logic", "prompt": "क्या यह सही है?", "reference": "हाँ"},
            {"id": "en-1", "category": "logic", "prompt": "Is this true?", "reference": "Yes"},
        ]
        with tempfile.TemporaryDirectory() as directory:
            report = validate_benchmark(self._write(Path(directory), tasks), 1)
        self.assertEqual(report["tasks"], 2)
        self.assertEqual(report["language_counts"], {"hi": 1, "en": 1})
        self.assertIn("HUMAN_REVIEW_REQUIRED", report["status"])

    def test_rejects_unbalanced_language_counts(self):
        tasks = [
            {"id": "hi-1", "category": "logic", "prompt": "प्रश्न?", "reference": "हाँ"},
            {"id": "hi-2", "category": "logic", "prompt": "दूसरा प्रश्न?", "reference": "नहीं"},
            {"id": "en-1", "category": "logic", "prompt": "Question?", "reference": "Yes"},
        ]
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "language counts"):
                validate_benchmark(self._write(Path(directory), tasks), 1)

    def test_rejects_duplicate_ids_and_schema_drift(self):
        duplicate = [
            {"id": "hi-1", "category": "logic", "prompt": "पहला?", "reference": "हाँ"},
            {"id": "hi-1", "category": "logic", "prompt": "दूसरा?", "reference": "नहीं"},
            {"id": "en-1", "category": "logic", "prompt": "Third?", "reference": "Yes"},
        ]
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "duplicate task id"):
                validate_benchmark(self._write(Path(directory), duplicate), 1)

            malformed = [
                {"id": "hi-1", "category": "logic", "prompt": "पहला?", "reference": "हाँ", "extra": 1},
                {"id": "en-1", "category": "logic", "prompt": "Second?", "reference": "Yes"},
            ]
            with self.assertRaisesRegex(ValueError, "exactly id"):
                validate_benchmark(self._write(Path(directory), malformed), 1)


if __name__ == "__main__":
    unittest.main()
