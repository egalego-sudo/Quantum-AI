"""Stream Parquet text columns into auditable UTF-8 splits without auto-approving data."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sqlite3
import tempfile
import unicodedata
from pathlib import Path
from urllib.parse import urlparse


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _valid_https(label: str, value: str) -> None:
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError(f"{label} must be a valid HTTPS URL")


def prepare_parquet(
    source: Path,
    train_output: Path,
    validation_output: Path,
    manifest_output: Path,
    dataset_prefix: str,
    source_url: str,
    license_id: str,
    license_url: str,
    languages: list[str],
    text_column: str = "text",
    validation_fraction: float = 0.1,
    seed: int = 2026,
    batch_size: int = 1024,
    max_input_mb: int = 4096,
    max_documents: int = 5_000_000,
    max_document_chars: int = 100_000,
    source_revision: str = "",
    source_files: list[str] | None = None,
) -> dict:
    """Read Parquet in bounded Arrow batches and hash-assign stable data splits.

    Exact duplicate hashes are stored in a temporary disk-backed SQLite index
    with an 8 MiB page cache, rather than a Python in-memory set. The split
    assignment is deterministic per document and seed.
    The generated manifest is always pending/not_permitted; human review is required.
    """
    if not 0.01 <= validation_fraction <= 0.5:
        raise ValueError("validation_fraction must be between 0.01 and 0.5")
    if seed < 0 or batch_size < 1 or max_input_mb < 1 or max_documents < 2:
        raise ValueError("seed must be non-negative and limits must be positive")
    if max_document_chars < 1 or not text_column.strip() or not dataset_prefix.strip():
        raise ValueError("text_column, dataset_prefix and max_document_chars must be valid")
    if not license_id.strip() or not languages or any(not item.strip() for item in languages):
        raise ValueError("license_id and language tags must be supplied")
    _valid_https("source_url", source_url)
    _valid_https("license_url", license_url)
    if source_revision and not source_revision.strip():
        raise ValueError("source_revision must be a non-empty pinned revision when supplied")
    if source_files is not None and (
        not source_files or any(not isinstance(item, str) or not item.strip() for item in source_files)
    ):
        raise ValueError("source_files must be a non-empty list of file identifiers")

    source = Path(source)
    train_output, validation_output, manifest_output = map(Path, (train_output, validation_output, manifest_output))
    outputs = [train_output.resolve(), validation_output.resolve(), manifest_output.resolve()]
    if len(set(outputs)) != 3 or source.resolve() in outputs:
        raise ValueError("source and all output paths must be distinct")
    if source.stat().st_size > max_input_mb * 1024 * 1024:
        raise ValueError(f"input exceeds configured {max_input_mb} MiB safety limit")
    source_sha256 = sha256_file(source)
    provenance_files = list(source_files) if source_files is not None else [source.name]

    try:
        import pyarrow.parquet as pq
    except ImportError as exc:
        raise RuntimeError("Parquet ingestion requires pyarrow; install with python -m pip install pyarrow") from exc

    parquet = pq.ParquetFile(source)
    if text_column not in parquet.schema_arrow.names:
        raise ValueError(f"text column {text_column!r} is missing from Parquet schema")
    for output in (train_output, validation_output, manifest_output):
        output.parent.mkdir(parents=True, exist_ok=True)

    temporary_paths: list[Path] = []
    train_count = validation_count = blank_count = duplicate_count = scanned_count = 0
    seed_bytes = str(seed).encode("ascii")
    fd, dedup_name = tempfile.mkstemp(prefix="quantum-corpus-dedup-", suffix=".sqlite3")
    os.close(fd)
    dedup_path = Path(dedup_name)
    temporary_paths.append(dedup_path)
    dedup_db = sqlite3.connect(dedup_path)
    dedup_db.execute("PRAGMA journal_mode=OFF")
    dedup_db.execute("PRAGMA synchronous=OFF")
    dedup_db.execute("PRAGMA temp_store=FILE")
    dedup_db.execute("PRAGMA cache_size=-8192")
    dedup_db.execute("CREATE TABLE seen_documents (sha256 TEXT PRIMARY KEY) WITHOUT ROWID")
    try:
        output_temp_paths = []
        handles = []
        for destination in (train_output, validation_output):
            fd, name = tempfile.mkstemp(prefix=destination.name + ".", suffix=".tmp", dir=destination.parent)
            temp_path = Path(name)
            temporary_paths.append(temp_path)
            output_temp_paths.append(temp_path)
            handles.append(os.fdopen(fd, "w", encoding="utf-8", newline="\n"))
        train_stream, validation_stream = handles
        try:
            for batch in parquet.iter_batches(batch_size=batch_size, columns=[text_column]):
                for raw in batch.column(0).to_pylist():
                    scanned_count += 1
                    if scanned_count > max_documents:
                        raise ValueError(f"row count exceeds safety limit of {max_documents}")
                    if raw is None:
                        blank_count += 1
                        continue
                    if not isinstance(raw, str):
                        raise ValueError(f"row {scanned_count} in {text_column!r} is not a string")
                    document = unicodedata.normalize("NFC", raw).strip()
                    if not document:
                        blank_count += 1
                        continue
                    if len(document) > max_document_chars:
                        raise ValueError(f"document at row {scanned_count} exceeds {max_document_chars} characters")
                    digest = hashlib.sha256(document.encode("utf-8")).hexdigest()
                    try:
                        dedup_db.execute("INSERT INTO seen_documents (sha256) VALUES (?)", (digest,))
                    except sqlite3.IntegrityError:
                        duplicate_count += 1
                        continue
                    assignment = hashlib.sha256(seed_bytes + b":" + digest.encode("ascii")).digest()
                    fraction = int.from_bytes(assignment[:8], "big") / float(2**64)
                    if fraction < validation_fraction:
                        validation_stream.write(document + "\n")
                        validation_count += 1
                    else:
                        train_stream.write(document + "\n")
                        train_count += 1
        finally:
            train_stream.close()
            validation_stream.close()
        dedup_db.commit()

        if train_count < 1 or validation_count < 1:
            raise ValueError(
                "deterministic split produced an empty side; increase corpus size or adjust validation_fraction/seed"
            )
        os.replace(output_temp_paths[0], train_output)
        os.replace(output_temp_paths[1], validation_output)
        # Keep temporary paths registered so the SQLite dedup database is removed in finally.

        records = []
        for suffix, path, split in (
            ("train", train_output, "train"),
            ("validation", validation_output, "validation"),
        ):
            records.append({
                "id": f"{dataset_prefix}-{suffix}",
                "name": f"{dataset_prefix} {suffix} split (review required)",
                "source_url": source_url,
                "source_revision": source_revision,
                "source_files": provenance_files,
                "source_sha256": source_sha256,
                "license_id": license_id,
                "license_url": license_url,
                "languages": languages,
                "sha256": sha256_file(path),
                "usage": "not_permitted",
                "split": split,
                "attribution": "REPLACE WITH REQUIRED ATTRIBUTION AFTER RIGHTS REVIEW",
                "review_status": "pending",
                "size_bytes": path.stat().st_size,
            })
        manifest = {"manifest_version": 1, "datasets": records}
        fd, manifest_tmp_name = tempfile.mkstemp(
            prefix=manifest_output.name + ".", suffix=".tmp", dir=manifest_output.parent
        )
        manifest_tmp = Path(manifest_tmp_name)
        temporary_paths.append(manifest_tmp)
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as manifest_stream:
            manifest_stream.write(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        os.replace(manifest_tmp, manifest_output)
    finally:
        dedup_db.close()
        for path in temporary_paths:
            path.unlink(missing_ok=True)

    return {
        "source_sha256": source_sha256,
        "source_rows_scanned": scanned_count,
        "unique_documents": train_count + validation_count,
        "duplicate_documents_removed": duplicate_count,
        "blank_rows_removed": blank_count,
        "train_documents": train_count,
        "validation_documents": validation_count,
        "train_sha256": records[0]["sha256"],
        "validation_sha256": records[1]["sha256"],
        "manifest_template": str(manifest_output),
        "approval_status": "NOT APPROVED: review rights, license, attribution, privacy, quality and contamination before changing manifest fields",
    }


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Parquet file")
    parser.add_argument("--text-column", default="text")
    parser.add_argument("--train-output", required=True)
    parser.add_argument("--validation-output", required=True)
    parser.add_argument("--manifest-output", required=True)
    parser.add_argument("--dataset-prefix", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--source-revision", default="", help="Pinned immutable source revision/commit")
    parser.add_argument("--source-file", action="append", dest="source_files", help="Exact source file identifier; repeat for multiple files")
    parser.add_argument("--license-id", required=True)
    parser.add_argument("--license-url", required=True)
    parser.add_argument("--languages", required=True, help="comma-separated tags, e.g. hi,en")
    parser.add_argument("--validation-fraction", type=float, default=0.1)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--batch-size", type=int, default=1024)
    parser.add_argument("--max-input-mb", type=int, default=4096)
    parser.add_argument("--max-documents", type=int, default=5_000_000)
    parser.add_argument("--max-document-chars", type=int, default=100_000)
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    report = prepare_parquet(
        Path(args.input), Path(args.train_output), Path(args.validation_output),
        Path(args.manifest_output), args.dataset_prefix, args.source_url,
        args.license_id, args.license_url,
        [item.strip() for item in args.languages.split(",") if item.strip()],
        args.text_column, args.validation_fraction, args.seed, args.batch_size,
        args.max_input_mb, args.max_documents, args.max_document_chars,
        args.source_revision, args.source_files,
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
