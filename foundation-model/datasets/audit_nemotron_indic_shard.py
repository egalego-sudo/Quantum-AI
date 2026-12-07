#!/usr/bin/env python3
"""Audit a locally obtained NVIDIA Indic Parquet shard; never approves or trains it.

This is an evidence collector only. It requires an immutable Hub commit SHA,
checks row-level provenance/license fields, hashes the exact local file, and
prints aggregate metadata without exposing corpus text. A passing report is
NOT legal, privacy, consent, quality, or model-license approval.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

REQUIRED_FIELDS = (
    "language_code", "text", "_source_repo", "_source_config",
    "_subset_key", "_tier", "_source_file", "license", "source_uuid",
)
REVISION_RE = re.compile(r"^[0-9a-f]{40}$")


def summarize_rows(rows, expected_config: str) -> dict:
    """Summarize provenance without returning or printing any text content."""
    counts = Counter()
    licenses = Counter()
    sources = Counter()
    subsets = Counter()
    missing = Counter()
    invalid_config = 0
    empty_text = 0
    row_count = 0

    for row in rows:
        row_count += 1
        for field in REQUIRED_FIELDS:
            value = row.get(field)
            if value is None or (isinstance(value, str) and not value.strip()):
                missing[field] += 1
        if row.get("language_code") != expected_config:
            invalid_config += 1
        if not isinstance(row.get("text"), str) or not row["text"].strip():
            empty_text += 1

        license_value = row.get("license")
        source_repo = row.get("_source_repo")
        subset = row.get("_subset_key")
        licenses[str(license_value) if license_value is not None else "<missing>"] += 1
        sources[str(source_repo) if source_repo is not None else "<missing>"] += 1
        subsets[str(subset) if subset is not None else "<missing>"] += 1

    return {
        "rows": row_count,
        "expected_config": expected_config,
        "invalid_config_rows": invalid_config,
        "empty_text_rows": empty_text,
        "missing_required_fields": dict(sorted(missing.items())),
        "license_counts": dict(sorted(licenses.items())),
        "source_repo_counts": dict(sorted(sources.items())),
        "subset_counts": dict(sorted(subsets.items())),
        "candidate_only": True,
        "training_permitted": False,
    }


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def audit_parquet(path: Path, revision: str, expected_config: str) -> dict:
    if not REVISION_RE.fullmatch(revision):
        raise ValueError("--dataset-revision must be a full 40-character lowercase commit SHA")
    if expected_config != "hi-Deva-IN":
        raise ValueError("this first bounded audit accepts only hi-Deva-IN")
    try:
        import pyarrow.parquet as pq
    except ImportError as exc:
        raise RuntimeError("pyarrow is required; install the project's approved audit dependency") from exc

    parquet = pq.ParquetFile(path)
    available = set(parquet.schema_arrow.names)
    absent = sorted(set(REQUIRED_FIELDS) - available)
    if absent:
        raise ValueError("Parquet schema is missing required provenance fields: " + ", ".join(absent))

    def rows():
        for batch in parquet.iter_batches(batch_size=1024, columns=list(REQUIRED_FIELDS)):
            yield from batch.to_pylist()

    summary = summarize_rows(rows(), expected_config)
    summary.update({
        "dataset_revision": revision,
        "artifact_file": path.name,
        "artifact_size_bytes": path.stat().st_size,
        "artifact_sha256": sha256_file(path),
        "schema_fields": sorted(available),
        "source_revisions_pinned_by_dataset_card": False,
        "source_revision_review_required": True,
        "model_license_review_required": True,
        "privacy_and_bilingual_human_review_required": True,
        "status": "AUDIT_ONLY_NOT_APPROVED",
    })
    if summary["rows"] == 0:
        raise ValueError("Parquet shard contains zero rows")
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parquet", type=Path, required=True)
    parser.add_argument("--dataset-revision", required=True,
                        help="Immutable 40-character Hugging Face commit SHA")
    parser.add_argument("--config", default="hi-Deva-IN")
    args = parser.parse_args()
    try:
        report = audit_parquet(args.parquet, args.dataset_revision, args.config)
    except (OSError, ValueError, RuntimeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(report, ensure_ascii=False, sort_keys=True, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
