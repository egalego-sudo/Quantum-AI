"""Validate paired Hindi-English reasoning benchmark drafts (stdlib only)."""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

FIELDS = {"id", "category", "prompt", "reference"}
ID_RE = re.compile(r"^(hi|en)-([a-z][a-z0-9_]*)-(\\d{2})$")
DEVANAGARI_RE = re.compile(r"[\\u0900-\\u097F]")
LATIN_RE = re.compile(r"[A-Za-z]")
EXPECTED_CATEGORY_PAIR_COUNTS = {
    "logic": 5,
    "mathematics": 12,
    "arithmetic": 4,
    "physics": 3,
    "chemistry": 2,
    "biology": 2,
    "astronomy": 2,
    "computer_science": 3,
    "programming": 2,
    "comprehension": 2,
}


def validate_benchmark(
    path: Path,
    expected_pairs: int = 37,
    expected_category_pair_counts: dict[str, int] | None = None,
) -> dict[str, object]:
    if expected_pairs < 1:
        raise ValueError("expected_pairs must be positive")
    if expected_category_pair_counts is not None:
        if any(not isinstance(count, int) or count < 1 for count in expected_category_pair_counts.values()):
            raise ValueError("expected category pair counts must be positive integers")
        if sum(expected_category_pair_counts.values()) != expected_pairs:
            raise ValueError("expected category pair counts must sum to expected_pairs")
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as exc:
        raise ValueError(f"cannot read UTF-8 benchmark: {exc}") from exc

    records: dict[tuple[str, str], dict[str, str]] = {}
    seen_prompts: set[str] = set()
    category_counts: dict[str, Counter[str]] = defaultdict(Counter)

    for line_number, line in enumerate(lines, 1):
        if not line.strip():
            raise ValueError(f"blank line at {line_number}")
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid JSON on line {line_number}") from exc
        if not isinstance(item, dict) or set(item) != FIELDS:
            raise ValueError(f"line {line_number} must contain exactly id, category, prompt, reference")
        if any(not isinstance(item[key], str) or not item[key].strip() for key in FIELDS):
            raise ValueError(f"line {line_number}: all fields must be non-empty strings")

        match = ID_RE.fullmatch(item["id"])
        if not match:
            raise ValueError(f"line {line_number}: id must be hi|en-category-NN")
        language, id_category, pair_number = match.groups()
        if item["category"] != id_category:
            raise ValueError(f"line {line_number}: category does not match id")
        pair_key = (id_category, pair_number)
        if (language, *pair_key) in records:
            raise ValueError(f"duplicate task id: {item['id']}")
        prompt = item["prompt"].strip()
        prompt_key = prompt.casefold()
        if prompt_key in seen_prompts:
            raise ValueError(f"duplicate prompt: {item['id']}")
        if len(prompt) > 1000 or len(item["reference"]) > 200:
            raise ValueError(f"line {line_number}: prompt or reference exceeds limits")
        if "\\n" in prompt or "\\n" in item["reference"]:
            raise ValueError(f"line {line_number}: embedded newlines are not allowed")
        if language == "hi" and not DEVANAGARI_RE.search(prompt):
            raise ValueError(f"line {line_number}: Hindi prompt has no Devanagari characters")
        if language == "en" and not LATIN_RE.search(prompt):
            raise ValueError(f"line {line_number}: English prompt has no Latin characters")

        records[(language, *pair_key)] = item
        seen_prompts.add(prompt_key)
        category_counts[id_category][language] += 1

    pair_keys = {(category, number) for _, category, number in records}
    if len(pair_keys) != expected_pairs:
        raise ValueError(f"expected {expected_pairs} bilingual pairs, got {len(pair_keys)}")
    for category, number in sorted(pair_keys):
        if ("hi", category, number) not in records or ("en", category, number) not in records:
            raise ValueError(f"incomplete language pair: {category}-{number}")
        hi = records[("hi", category, number)]
        en = records[("en", category, number)]
        if hi["category"] != en["category"]:
            raise ValueError(f"category mismatch in pair: {category}-{number}")
        translated_answers = {
            "हाँ": "Yes",
            "नहीं": "No",
            "थाइमिन": "Thymine",
            "ऑक्सीजन": "Oxygen",
            "दूरी": "Distance",
        }
        expected_english = translated_answers.get(hi["reference"], hi["reference"])
        if expected_english != en["reference"]:
            raise ValueError(f"reference answer mismatch in pair: {category}-{number}")

    if not category_counts:
        raise ValueError("benchmark contains no categories")
    for category, counts in category_counts.items():
        if counts["hi"] != counts["en"]:
            raise ValueError(f"unbalanced category {category}: {dict(counts)}")

    actual_category_pair_counts = {
        category: counts["hi"] for category, counts in sorted(category_counts.items())
    }
    if expected_category_pair_counts is not None:
        expected_counts = dict(sorted(expected_category_pair_counts.items()))
        if actual_category_pair_counts != expected_counts:
            raise ValueError(
                "category pair distribution mismatch: "
                f"expected {expected_counts}, got {actual_category_pair_counts}"
            )

    return {
        "tasks": len(records),
        "pairs": len(pair_keys),
        "language_counts": {
            "hi": sum(c["hi"] for c in category_counts.values()),
            "en": sum(c["en"] for c in category_counts.values()),
        },
        "category_pair_counts": actual_category_pair_counts,
        "status": "STRUCTURE_VALID — BILINGUAL_HUMAN_REVIEW_REQUIRED",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        default=str(Path(__file__).with_name("drafts") / "reasoning-benchmark-v2.jsonl"),
    )
    parser.add_argument("--expected-pairs", type=int, default=37)
    args = parser.parse_args()
    try:
        expected_categories = EXPECTED_CATEGORY_PAIR_COUNTS if args.expected_pairs == 37 else None
        report = validate_benchmark(
            Path(args.input), args.expected_pairs, expected_categories
        )
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
