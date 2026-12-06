"""Prepare supervised instruction/response text; never auto-approve training data."""
from __future__ import annotations

import argparse
import hashlib
import json
import unicodedata
from pathlib import Path
from urllib.parse import urlparse


def prepare_instructions(
    source: Path,
    output: Path,
    manifest_output: Path,
    dataset_id: str,
    source_url: str,
    license_id: str,
    license_url: str,
    languages: list[str],
    max_input_mb: int = 64,
    max_examples: int = 200_000,
) -> dict:
    if not dataset_id.strip() or not license_id.strip() or not languages:
        raise ValueError("dataset_id, license_id and languages are required")
    for name, url in (("source_url", source_url), ("license_url", license_url)):
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError(f"{name} must be a valid HTTPS URL")
    if max_input_mb < 1 or max_examples < 1:
        raise ValueError("input and example limits must be positive")
    if len({source.resolve(), output.resolve(), manifest_output.resolve()}) != 3:
        raise ValueError("source, corpus output and manifest output must be distinct")
    if source.stat().st_size > max_input_mb * 1024 * 1024:
        raise ValueError(f"input exceeds configured {max_input_mb} MiB safety limit")

    rendered: list[str] = []
    seen: set[str] = set()
    duplicates = 0
    with source.open("r", encoding="utf-8-sig") as stream:
        for line_number, line in enumerate(stream, 1):
            if not line.strip():
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"invalid JSON on line {line_number}") from exc
            if not isinstance(item, dict) or set(item) != {"prompt", "response"}:
                raise ValueError(f"line {line_number} must contain exactly prompt and response")
            prompt = unicodedata.normalize("NFC", item["prompt"]).strip() if isinstance(item["prompt"], str) else ""
            response = unicodedata.normalize("NFC", item["response"]).strip() if isinstance(item["response"], str) else ""
            if not prompt or not response:
                raise ValueError(f"line {line_number} has an empty prompt or response")
            if len(prompt) > 20_000 or len(response) > 40_000:
                raise ValueError(f"line {line_number} exceeds the per-field size limit")
            example = f"### Instruction\n{prompt}\n\n### Response\n{response}"
            digest = hashlib.sha256(example.encode("utf-8")).hexdigest()
            if digest in seen:
                duplicates += 1
                continue
            seen.add(digest)
            rendered.append(example)
            if len(rendered) > max_examples:
                raise ValueError(f"example count exceeds safety limit of {max_examples}")
    if not rendered:
        raise ValueError("at least one valid instruction example is required")

    output.parent.mkdir(parents=True, exist_ok=True)
    manifest_output.parent.mkdir(parents=True, exist_ok=True)
    content = "\n\n".join(rendered) + "\n"
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(output)
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    record = {
        "id": dataset_id,
        "name": f"{dataset_id} instruction corpus (review required)",
        "source_url": source_url,
        "license_id": license_id,
        "license_url": license_url,
        "languages": languages,
        "sha256": digest,
        "usage": "not_permitted",
        "split": "train",
        "attribution": "REPLACE AFTER RIGHTS AND ATTRIBUTION REVIEW",
        "review_status": "pending",
        "size_bytes": output.stat().st_size,
    }
    manifest_output.write_text(
        json.dumps({"manifest_version": 1, "datasets": [record]}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return {
        "examples": len(rendered),
        "duplicates_removed": duplicates,
        "corpus_sha256": digest,
        "manifest": str(manifest_output),
        "approval_status": "NOT APPROVED: human review of rights, privacy, consent, quality and contamination is required",
    }


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--manifest-output", required=True)
    parser.add_argument("--dataset-id", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--license-id", required=True)
    parser.add_argument("--license-url", required=True)
    parser.add_argument("--languages", default="en,hi")
    parser.add_argument("--max-input-mb", type=int, default=64)
    parser.add_argument("--max-examples", type=int, default=200_000)
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    report = prepare_instructions(
        Path(args.input), Path(args.output), Path(args.manifest_output),
        args.dataset_id, args.source_url, args.license_id, args.license_url,
        [part.strip() for part in args.languages.split(",") if part.strip()],
        args.max_input_mb, args.max_examples,
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
