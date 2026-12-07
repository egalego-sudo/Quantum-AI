"""Validate the draft bilingual reasoning benchmark without approving it."""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

REQUIRED_FIELDS = {"id", "category", "prompt", "reference"}
LANGUAGE_PREFIXES = ("hi-", "en-")


def validate_benchmark(path: Path, expected_per_language: int = 24) -> dict[str, object]:
    if expected_per_language < 1:
        raise ValueError("expected_per_language must be positive")
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as exc:
        raise ValueError(f"cannot read UTF-8 benchmark: {exc}") from exc

    tasks: list[dict[str, str]] = []
    seen_ids: set[str] = set()
    seen_prompts: set[str] = set()
    language_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()

    for line_number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid JSON on line {line_number}") from exc
        if not isinstance(item, dict) or set(item) != REQUIRED_FIELDS:
            raise ValueError(
                f"line {line_number} must contain exactly id, category, prompt, reference"
            )
        for field in REQUIRED_FIELDS:
            if not isinstance(item[field], str) or not item[field].strip():
                raise ValueError(f"line {line_number}: {field} must be a non-empty string")

        task_id = item["id"]
        prefix = next((p for p in LANGUAGE_PREFIXES if task_id.startswith(p)), None)
        if prefix is None:
            raise ValueError(f"line {line_number}: id must start with hi- or en-")
        if task_id in seen_ids:
            raise ValueError(f"duplicate task id: {task_id}")
        prompt_key = item["prompt"].strip().casefold()
        if prompt_key in seen_prompts:
            raise ValueError(f"duplicate prompt: {task_id}")
        if len(item["prompt"]) > 1000 or len(item["reference"]) > 200:
            raise ValueError(f"line {line_number}: prompt or reference exceeds limits")
        if "\n" in item["prompt"] or "\n" in item["reference"]:
            raise ValueError(f"line {line_number}: embedded newlines are not allowed")

        seen_ids.add(task_id)
        seen_prompts.add(prompt_key)
        language_counts[prefix[:2]] += 1
        category_counts[item["category"]] += 1
        tasks.append(item)

    if not tasks:
        raise ValueError("benchmark contains no tasks")
    expected = {"hi": expected_per_language, "en": expected_per_language}
    actual = {key: language_counts[key] for key in ("hi", "en")}
    if actual != expected:
        raise ValueError(f"expected language counts {expected}, got {actual}")
    return {
        "tasks": len(tasks),
        "language_counts": actual,
        "category_counts": dict(sorted(category_counts.items())),
        "status": "STRUCTURE_VALID — HUMAN_REVIEW_REQUIRED",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        default=str(Path(__file__).with_name("drafts") / "reasoning-benchmark-v2.jsonl"),
    )
    parser.add_argument("--expected-per-language", type=int, default=24)
    args = parser.parse_args()
    try:
        report = validate_benchmark(Path(args.input), args.expected_per_language)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
