"""Validate the QUANTUM AI dataset governance manifest using only the stdlib."""
from __future__ import annotations

import hashlib
import json
import os
import re
import stat
import sys
from pathlib import Path
from urllib.parse import urlparse

MANIFEST = Path(__file__).with_name("manifest.json")
HEX_SHA256 = re.compile(r"^[0-9a-f]{64}$")
IMMUTABLE_REVISION = re.compile(r"^[0-9a-f]{40}$")
ALLOWED_USAGE = {"train", "evaluate", "reference_only", "not_permitted"}
ALLOWED_SPLITS = {"train", "validation", "test", "unspecified"}
ALLOWED_REVIEW = {"approved", "pending", "rejected"}

REQUIRED = {
    "id", "name", "source_url", "license_id", "license_url",
    "languages", "sha256", "usage", "split", "attribution",
    "review_status",
}


def _https_url(value: object) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc)


def validate_manifest(data: object) -> list[str]:
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["manifest root must be an object"]
    if type(data.get("manifest_version")) is not int or data.get("manifest_version") != 1:
        errors.append("manifest_version must equal 1")
    datasets = data.get("datasets")
    if not isinstance(datasets, list):
        return errors + ["datasets must be an array"]

    seen_ids: set[str] = set()
    seen_hashes: set[str] = set()
    for index, record in enumerate(datasets):
        prefix = f"datasets[{index}]"
        if not isinstance(record, dict):
            errors.append(f"{prefix} must be an object")
            continue
        missing = REQUIRED - record.keys()
        if missing:
            errors.append(f"{prefix} missing fields: {', '.join(sorted(missing))}")
            continue

        identifier = record["id"]
        if not isinstance(identifier, str) or not identifier.strip():
            errors.append(f"{prefix}.id must be a non-empty string")
        elif identifier in seen_ids:
            errors.append(f"{prefix}.id is duplicated: {identifier}")
        else:
            seen_ids.add(identifier)

        for field in ("name", "license_id", "attribution"):
            if not isinstance(record[field], str) or not record[field].strip():
                errors.append(f"{prefix}.{field} must be a non-empty string")

        for field in ("source_url", "license_url"):
            if not _https_url(record[field]):
                errors.append(f"{prefix}.{field} must be an HTTPS URL")

        languages = record["languages"]
        if (
            not isinstance(languages, list)
            or not languages
            or any(not isinstance(lang, str) or not re.fullmatch(r"[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*", lang) for lang in languages)
        ):
            errors.append(f"{prefix}.languages must be a non-empty list of BCP-47-like tags")

        digest = record["sha256"]
        if not isinstance(digest, str) or not HEX_SHA256.fullmatch(digest):
            errors.append(f"{prefix}.sha256 must be 64 lowercase hexadecimal characters")
        elif digest in seen_hashes:
            errors.append(f"{prefix}.sha256 is duplicated")
        else:
            seen_hashes.add(digest)

        usage = record["usage"]
        split = record["split"]
        review_status = record["review_status"]
        if not isinstance(usage, str) or usage not in ALLOWED_USAGE:
            errors.append(f"{prefix}.usage is not an allowed explicit permission")
        if not isinstance(split, str) or split not in ALLOWED_SPLITS:
            errors.append(f"{prefix}.split is invalid")
        if not isinstance(review_status, str) or review_status not in ALLOWED_REVIEW:
            errors.append(f"{prefix}.review_status is invalid")
        if usage == "train" and split != "train":
            errors.append(f"{prefix}: training use requires split=train")
        if usage == "evaluate" and split not in {"validation", "test"}:
            errors.append(f"{prefix}: evaluation use requires split=validation or split=test")
        if usage == "train" and review_status != "approved":
            errors.append(f"{prefix}: training use requires approved review_status")
        if review_status == "approved" and isinstance(usage, str) and usage in {"train", "evaluate"}:
            for field in ("source_revision", "reviewed_by", "reviewed_at", "review_evidence"):
                if not isinstance(record.get(field), str) or not record[field].strip():
                    errors.append(f"{prefix}: approved {usage} record requires non-empty {field}")
            revision = record.get("source_revision")
            if isinstance(revision, str) and revision.strip() and not IMMUTABLE_REVISION.fullmatch(revision):
                errors.append(
                    f"{prefix}: approved {usage} record source_revision must be an immutable 40-character lowercase commit SHA"
                )
            source_files = record.get("source_files")
            if not isinstance(source_files, list) or not source_files or any(
                not isinstance(item, str) or not item.strip() for item in source_files
            ):
                errors.append(f"{prefix}: approved {usage} record requires non-empty source_files")
            if record.get("privacy_review") is not True:
                errors.append(f"{prefix}: approved {usage} record requires privacy_review=true")
            if usage == "train" and record.get("commercial_use_approved") is not True:
                errors.append(f"{prefix}: training requires explicit commercial_use_approved=true")
        if "size_bytes" in record and (
            not isinstance(record["size_bytes"], int)
            or isinstance(record["size_bytes"], bool)
            or record["size_bytes"] < 0
        ):
            errors.append(f"{prefix}.size_bytes must be a non-negative integer")

    return errors



def _sha256_regular_file(path: Path, label: str) -> str:
    """Hash a regular file through one no-follow descriptor and reject mutation."""
    if path.is_symlink():
        raise ValueError(f"{label} must not be a symlink")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    try:
        descriptor = os.open(path, flags)
        with os.fdopen(descriptor, "rb") as handle:
            before = os.fstat(handle.fileno())
            if not stat.S_ISREG(before.st_mode):
                raise ValueError(f"{label} must be a regular file")

            def digest_open_file() -> str:
                digest = hashlib.sha256()
                handle.seek(0)
                for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                    digest.update(chunk)
                return digest.hexdigest()

            first_digest = digest_open_file()
            middle = os.fstat(handle.fileno())
            second_digest = digest_open_file()
            after = os.fstat(handle.fileno())
            identity = lambda item: (
                item.st_dev, item.st_ino, item.st_size,
                item.st_mtime_ns, item.st_ctime_ns,
            )
            if (identity(before) != identity(middle)
                    or identity(middle) != identity(after)
                    or first_digest != second_digest):
                raise ValueError(f"{label} changed while its SHA-256 was being verified")
            return first_digest
    except OSError as exc:
        raise ValueError(f"cannot safely read {label}: {exc}") from exc



def _read_manifest(manifest_path: Path) -> object:
    """Read and parse one stable manifest snapshot through a no-follow descriptor."""
    if manifest_path.is_symlink():
        raise ValueError("dataset manifest must not be a symlink")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    try:
        descriptor = os.open(manifest_path, flags)
        with os.fdopen(descriptor, "rb") as handle:
            before = os.fstat(handle.fileno())
            if not stat.S_ISREG(before.st_mode):
                raise ValueError("dataset manifest must be a regular file")
            raw = handle.read()
            after = os.fstat(handle.fileno())
            identity = lambda item: (
                item.st_dev, item.st_ino, item.st_size,
                item.st_mtime_ns, item.st_ctime_ns,
            )
            if identity(before) != identity(after) or len(raw) != after.st_size:
                raise ValueError("dataset manifest changed while it was being read")
    except OSError as exc:
        raise ValueError(f"cannot safely read dataset manifest: {exc}") from exc
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot parse dataset manifest: {exc}") from exc


def verify_training_corpus(manifest_path: Path, dataset_id: str, corpus_path: Path) -> dict:
    """Require an approved training record and hash the artifact in bounded chunks."""
    data = _read_manifest(manifest_path)
    errors = validate_manifest(data)
    if errors:
        raise ValueError("dataset manifest is invalid: " + "; ".join(errors))
    matches = [item for item in data["datasets"] if item["id"] == dataset_id]
    if len(matches) != 1:
        raise ValueError(f"dataset_id must identify exactly one manifest record: {dataset_id}")
    record = matches[0]
    if record["usage"] != "train" or record["review_status"] != "approved":
        raise ValueError("dataset is not approved for training")
    if record["split"] != "train":
        raise ValueError("training requires a dataset record with split=train")
    if _sha256_regular_file(corpus_path, "training corpus") != record["sha256"]:
        raise ValueError("local corpus SHA-256 does not match the approved manifest record")
    return record


def main() -> int:
    try:
        data = _read_manifest(MANIFEST)
    except ValueError as exc:
        print(f"Manifest read error: {exc}", file=sys.stderr)
        return 2

    errors = validate_manifest(data)
    if errors:
        print("\n".join(f"ERROR: {error}" for error in errors), file=sys.stderr)
        return 1
    print(f"Dataset manifest valid: {len(data['datasets'])} record(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())



def verify_evaluation_corpus(manifest_path: Path, dataset_id: str, corpus_path: Path) -> dict:
    """Require an approved held-out evaluation record and exact artifact hash."""
    data = _read_manifest(manifest_path)
    errors = validate_manifest(data)
    if errors:
        raise ValueError("dataset manifest is invalid: " + "; ".join(errors))
    matches = [item for item in data["datasets"] if item["id"] == dataset_id]
    if len(matches) != 1:
        raise ValueError(f"dataset_id must identify exactly one manifest record: {dataset_id}")
    record = matches[0]
    if record["usage"] != "evaluate" or record["review_status"] != "approved":
        raise ValueError("dataset is not approved for evaluation")
    if record["split"] not in {"validation", "test"}:
        raise ValueError("evaluation requires split=validation or split=test")
    if _sha256_regular_file(corpus_path, "evaluation corpus") != record["sha256"]:
        raise ValueError("evaluation corpus SHA-256 does not match the manifest record")
    return record
