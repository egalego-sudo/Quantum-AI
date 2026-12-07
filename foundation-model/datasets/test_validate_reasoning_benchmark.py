import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_reasoning_benchmark import validate_benchmark


def pair(hi_prompt="क्या यह सही है?", en_prompt="Is this correct?"):
    return [
        {"id": "hi-logic-01", "category": "logic", "prompt": hi_prompt, "reference": "हाँ"},
        {"id": "en-logic-01", "category": "logic", "prompt": en_prompt, "reference": "Yes"},
    ]


class BilingualBenchmarkValidationTests(unittest.TestCase):
    def write(self, tasks):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = Path(temp.name) / "benchmark.jsonl"
        path.write_text(
            "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in tasks),
            encoding="utf-8",
        )
        return path

    def test_accepts_complete_balanced_pair(self):
        report = validate_benchmark(self.write(pair()), expected_pairs=1)
        self.assertEqual(report["tasks"], 2)
        self.assertEqual(report["language_counts"], {"hi": 1, "en": 1})
        self.assertIn("HUMAN_REVIEW_REQUIRED", report["status"])

    def test_rejects_missing_language_partner(self):
        with self.assertRaisesRegex(ValueError, "incomplete language pair"):
            validate_benchmark(self.write(pair()[:1]), expected_pairs=1)

    def test_rejects_missing_category_partner(self):
        tasks = pair() + [
            {"id": "hi-mathematics-01", "category": "mathematics", "prompt": "2+2 कितना है?", "reference": "4"},
            {"id": "en-mathematics-01", "category": "mathematics", "prompt": "What is 2+2?", "reference": "4"},
            {"id": "hi-mathematics-02", "category": "mathematics", "prompt": "3+3 कितना है?", "reference": "6"},
        ]
        with self.assertRaisesRegex(ValueError, "incomplete language pair"):
            validate_benchmark(self.write(tasks), expected_pairs=3)

    def test_rejects_duplicate_ids(self):
        tasks = pair() + [
            {"id": "hi-logic-01", "category": "logic", "prompt": "दूसरा प्रश्न?", "reference": "नहीं"},
            {"id": "en-logic-02", "category": "logic", "prompt": "Another question?", "reference": "No"},
        ]
        with self.assertRaisesRegex(ValueError, "duplicate task id"):
            validate_benchmark(self.write(tasks), expected_pairs=2)

    def test_rejects_duplicate_prompts(self):
        tasks = pair(hi_prompt="क्या यह सही है? Is this correct?", en_prompt="क्या यह सही है? Is this correct?")
        with self.assertRaisesRegex(ValueError, "duplicate prompt"):
            validate_benchmark(self.write(tasks), expected_pairs=1)

    def test_rejects_wrong_language_script(self):
        tasks = [
            {"id": "hi-logic-01", "category": "logic", "prompt": "Is this correct?", "reference": "हाँ"},
            {"id": "en-logic-01", "category": "logic", "prompt": "Is this correct?", "reference": "Yes"},
        ]
        with self.assertRaisesRegex(ValueError, "Hindi prompt has no Devanagari"):
            validate_benchmark(self.write(tasks), expected_pairs=1)

    def test_rejects_schema_drift(self):
        tasks = pair()
        tasks[0]["unexpected"] = "field"
        with self.assertRaisesRegex(ValueError, "exactly id"):
            validate_benchmark(self.write(tasks), expected_pairs=1)

    def test_rejects_category_id_mismatch(self):
        tasks = pair()
        tasks[0]["category"] = "mathematics"
        with self.assertRaisesRegex(ValueError, "category does not match id"):
            validate_benchmark(self.write(tasks), expected_pairs=1)

    def test_rejects_mismatched_translated_reference_answers(self):
        tasks = pair()
        tasks[1]["reference"] = "No"
        with self.assertRaisesRegex(ValueError, "reference answer mismatch"):
            validate_benchmark(self.write(tasks), expected_pairs=1)

    def test_rejects_wrong_pair_count(self):
        with self.assertRaisesRegex(ValueError, "expected 2 bilingual pairs"):
            validate_benchmark(self.write(pair()), expected_pairs=2)

    def test_rejects_unexpected_category_distribution(self):\n        with self.assertRaisesRegex(ValueError, "category pair distribution mismatch"):\n            validate_benchmark(\n                self.write(pair()),\n                expected_pairs=1,\n                expected_category_pair_counts={"mathematics": 1},\n            )\n\n    def test_rejects_category_counts_not_summing_to_pair_count(self):\n        with self.assertRaisesRegex(ValueError, "must sum to expected_pairs"):\n            validate_benchmark(\n                self.write(pair()),\n                expected_pairs=1,\n                expected_category_pair_counts={"logic": 2},\n            )\n\n    def test_rejects_blank_lines(self):
        path = self.write(pair())
        path.write_text(path.read_text(encoding="utf-8") + "\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "blank line"):
            validate_benchmark(path, expected_pairs=1)


if __name__ == "__main__":
    unittest.main()
