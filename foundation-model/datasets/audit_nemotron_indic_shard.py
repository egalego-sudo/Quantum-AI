#!/usr/bin/env python3
"""Audit a locally obtained NVIDIA Indic Parquet shard; never approves or trains it.

Evidence collector only. Requires an immutable Hub commit SHA, checks the
published Indic row schema and provenance/license fields, hashes the exact
local file, and emits aggregate metadata without printing corpus text.
A passing report is NOT legal, privacy, consent, quality, or model-license approval.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
from collections import Counter
from pathlib import Path

REQUIRED_FIELDS = (
    "uuid", "text", "language_code", "source_text", "metadata",
    "_source_repo", "_source_config", "_subset_key", "_tier",
    "_source_file", "license", "source_uuid",
)
REVISION_RE = re.compile(r"^[0-9a-f]{40}$")


def _model_names(metadata):
    """Extract only model identifiers from structured metadata, never raw text."""
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata)
        except (json.JSONDecodeError, TypeError):
            return ["<metadata-not-json>"]
    if not isinstance(metadata, dict):
        return ["<metadata-unstructured>"]
    value = metadata.get("models_used")
    if value is None:
        return ["<not-recorded>"]
    if isinstance(value, str):
        return [value]
    if isinstance(value, (list, tuple)):
        return [str(item) for item in value] or ["<empty>"]
    return ["<unexpected-models_used-type>"]


def summarize_rows(rows, expected_config: str) -> dict:
    """Summarize provenance without returning or printing source or target text."""
    licenses = Counter()
    sources = Counter()
    subsets = Counter()
    models = Counter()
    missing = Counter()
    invalid_config = 0
    empty_text = 0
    empty_source_text = 0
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
        if not isinstance(row.get("source_text"), str) or not row["source_text"].strip():
            empty_source_text += 1

        license_value = row.get("license")
        source_repo = row.get("_source_repo")
        subset = row.get("_subset_key")
        licenses[str(license_value) if license_value is not None else "<missing>"] += 1
        sources[str(source_repo) if source_repo is not None else "<missing>"] += 1
        subsets[str(subset) if subset is not None else "<missing>"] += 1
        models.update(_model_names(row.get("metadata")))

    return {
        "rows": row_count,
        "expected_config": expected_config,
        "invalid_config_rows": invalid_config,
        "empty_target_text_rows": empty_text,
        "empty_source_text_rows": empty_source_text,
        "missing_required_fields": dict(sorted(missing.items())),
        "license_counts": dict(sorted(licenses.items())),
        "source_repo_counts": dict(sorted(sources.items())),
        "subset_counts": dict(sorted(subsets.items())),
        "models_used_counts": dict(sorted(models.items())),
        "candidate_only": True,
        "training_permitted": False,
    }


def _sha256_handle(handle) -> str:
    digest = hashlib.sha256()
    handle.seek(0)
    for chunk in iter(lambda: handle.read(1024 * 1024), b""):
        digest.update(chunk)
    handle.seek(0)
    return digest.hexdigest()


def audit_parquet(path: Path, revision: str, expected_config: str) -> dict:
    if not REVISION_RE.fullmatch(revision):
        raise ValueError("--dataset-revision must be a full 40-character lowercase commit SHA")
    if expected_config != "hi-Deva-IN":
        raise ValueError("this first bounded audit accepts only hi-Deva-IN")
    if path.is_symlink():
        raise ValueError("Parquet artifact must not be a symlink")
    if not path.is_file():
        raise ValueError("Parquet artifact must be a regular file")
    try:
        import pyarrow.parquet as pq
    except ImportError as exc:
        raise RuntimeError("pyarrow is required; install the project's approved audit dependency") from exc

    # Open once without following a symlink where the platform supports O_NOFOLLOW.
    # Hash and parse through this same descriptor, then verify it did not change.
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError("Parquet artifact must be a regular file")
        digest_before = _sha256_handle(handle)
        parquet = pq.ParquetFile(handle)
        available = set(parquet.schema_arrow.names)
        absent = sorted(set(REQUIRED_FIELDS) - available)
        if absent:
            raise ValueError("Parquet schema is missing published Indic provenance fields: " + ", ".join(absent))

        def rows():
            for batch in parquet.iter_batches(batch_size=1024, columns=list(REQUIRED_FIELDS)):
                yield from batch.to_pylist()

        summary = summarize_rows(rows(), expected_config)
        digest_after = _sha256_handle(handle)
        after = os.fstat(handle.fileno())
        identity_before = (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns, before.st_ctime_ns)
        identity_after = (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns)
        if identity_before != identity_after or digest_before != digest_after:
            raise ValueError("Parquet artifact changed while it was being audited; refusing to report a misleading hash")

    summary.update({
        "dataset_revision": revision,
        "artifact_file": path.name,
        "artifact_size_bytes": after.st_size,
        "artifact_sha256": digest_before,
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
                        help="Immutable 40-character lowercase Hugging Face commit SHA")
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
