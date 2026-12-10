#!/usr/bin/env python3
"""Audit a local Common Voice-derived Hindi ASR subset without approving it.

The audit checks split metadata/audio correspondence, path safety, duplicate
clip references, empty files/transcripts, per-file SHA-256, and speaker leakage
when client_id is present. It never prints audio or transcript contents and
always reports candidate_only=true. It does not establish consent, legal
rights, human transcription quality, or model suitability.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from pathlib import Path, PurePosixPath

REVISION_RE = re.compile(r"^[0-9a-f]{40}$")
SPLITS = ("train", "test")


def _safe_clip_path(root: Path, split: str, relative: str) -> Path:
    if not isinstance(relative, str) or not relative.strip():
        raise ValueError("metadata contains an empty clip path")
    posix = PurePosixPath(relative)
    if "\\" in relative or posix.is_absolute() or any(part in {"", ".", ".."} for part in posix.parts):
        raise ValueError(f"unsafe clip path in metadata: {relative!r}")
    if len(posix.parts) == 1:
        posix = PurePosixPath("clips") / posix
    if posix.parts[0] != "clips" or len(posix.parts) != 2:
        raise ValueError(f"clip path must refer to split/clips/<filename>: {relative!r}")
    split_root = root / split
    clips_source = split_root / "clips"
    if clips_source.is_symlink():
        raise ValueError("clips directory must not be a symlink")
    base = clips_source.resolve()
    candidate_source = split_root / Path(*posix.parts)
    if candidate_source.is_symlink():
        raise ValueError("audio clip must not be a symlink")
    candidate = candidate_source.resolve()
    if candidate.parent != base:
        raise ValueError(f"clip path escapes clips directory: {relative!r}")
    return candidate


def _file_identity(info) -> tuple[int, int, int, int, int]:
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def _read_metadata(path: Path) -> tuple[list[dict[str, str]], bool]:
    """Read TSV through one no-follow descriptor and reject concurrent mutation."""
    import os
    import stat

    descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
    with os.fdopen(descriptor, "r", encoding="utf-8-sig", newline="") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError(f"metadata must be a regular file: {path.name}")
        reader = csv.DictReader(handle, delimiter="\\t")
        if not reader.fieldnames:
            raise ValueError(f"{path}: missing TSV header")
        fields = set(reader.fieldnames)
        filename_field = "file_name" if "file_name" in fields else "path" if "path" in fields else None
        if filename_field is None or "text" not in fields:
            raise ValueError(f"{path}: expected file_name/path and text columns")
        rows = [
            {"path": (row.get(filename_field) or "").strip(),
             "text": row.get("text") or "",
             "client_id": (row.get("client_id") or "").strip()}
            for row in reader
        ]
        after = os.fstat(handle.fileno())
        if _file_identity(before) != _file_identity(after):
            raise ValueError(f"metadata changed while being audited: {path.name}")
        return rows, "client_id" in fields


def _sha256(path: Path) -> tuple[int, str]:
    """Hash one no-follow regular-file descriptor and reject concurrent mutation."""
    import os
    import stat

    descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError("audio clip must be a regular file")
        digest = hashlib.sha256()
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
        after = os.fstat(handle.fileno())
        if _file_identity(before) != _file_identity(after):
            raise ValueError("audio clip changed while it was being audited")
        return after.st_size, digest.hexdigest()


def audit_split(root: Path, split: str, metadata_name: str) -> dict:
    split_root = root / split
    if split_root.is_symlink() or not split_root.is_dir():
        raise ValueError(f"split directory must be a real directory: {split}")
    metadata_component = PurePosixPath(metadata_name)
    if (not isinstance(metadata_name, str) or not metadata_name
            or metadata_component.is_absolute()
            or len(metadata_component.parts) != 1
            or metadata_component.name in {"", ".", ".."}
            or "/" in metadata_name or "\\" in metadata_name):
        raise ValueError("metadata filename must be a single filename inside its split directory")
    clips_dir = split_root / "clips"
    if clips_dir.is_symlink() or not clips_dir.is_dir():
        raise ValueError(f"clips directory must be a real directory: {clips_dir}")
    metadata_path = split_root / metadata_name
    if metadata_path.is_symlink():
        raise ValueError(f"metadata file must not be a symlink: {metadata_path}")
    if not metadata_path.is_file():
        raise ValueError(f"missing metadata file: {metadata_path}")
    rows, has_client_id_column = _read_metadata(metadata_path)
    seen: set[str] = set()
    referenced: set[str] = set()
    matched = []
    duplicate_refs = []
    unmatched_metadata_paths = []
    empty_audio = []
    empty_text = 0
    client_ids: set[str] = set()

    for index, row in enumerate(rows, 2):
        rel = row["path"]
        if rel in seen:
            duplicate_refs.append({"line": index, "path": rel})
            continue
        seen.add(rel)
        if not row["text"].strip():
            empty_text += 1
        if row["client_id"]:
            client_ids.add(row["client_id"])
        clip = _safe_clip_path(root, split, rel)
        try:
            clip_size, clip_hash = _sha256(clip)
        except FileNotFoundError:
            unmatched_metadata_paths.append(rel)
            continue
        if clip_size == 0:
            empty_audio.append(rel)
            continue
        referenced.add(clip.relative_to(split_root).as_posix())
        matched.append({
            "path": clip.relative_to(root).as_posix(),
            "size_bytes": clip_size,
            "sha256": clip_hash,
        })

    actual = {
        p.relative_to(split_root).as_posix()
        for p in clips_dir.iterdir()
        if p.is_file() and p.suffix.lower() == ".mp3"
    }
    unreferenced_audio = sorted(actual - referenced)
    aggregate = hashlib.sha256()
    for item in sorted(matched, key=lambda x: x["path"]):
        aggregate.update(item["path"].encode("utf-8"))
        aggregate.update(b"\0")
        aggregate.update(item["sha256"].encode("ascii"))
        aggregate.update(b"\n")

    return {
        "split": split,
        "metadata_file": metadata_name,
        "metadata_rows": len(rows),
        "unique_metadata_paths": len(seen),
        "matched_nonempty_audio": len(matched),
        "metadata_paths_without_audio_count": len(unmatched_metadata_paths),
        "metadata_paths_without_audio_examples": unmatched_metadata_paths[:20],
        "empty_audio_file_count": len(empty_audio),
        "empty_audio_file_examples": empty_audio[:20],
        "duplicate_metadata_path_count": len(duplicate_refs),
        "duplicate_metadata_path_examples": duplicate_refs[:20],
        "blank_transcript_rows": empty_text,
        "unreferenced_mp3_count": len(unreferenced_audio),
        "unreferenced_mp3_examples": unreferenced_audio[:20],
        "client_id_column_present": has_client_id_column,
        "distinct_client_ids": len(client_ids) if has_client_id_column else None,
        "matched_audio_total_bytes": sum(item["size_bytes"] for item in matched),
        "matched_audio_manifest_sha256": aggregate.hexdigest(),
        "file_hashes": matched,
        "_client_ids": client_ids,
    }


def audit(root: Path, revision: str, train_metadata: str, test_metadata: str) -> dict:
    if not REVISION_RE.fullmatch(revision):
        raise ValueError("source revision must be a full 40-character lowercase commit SHA")
    if root.is_symlink():
        raise ValueError("snapshot root must not be a symlink")
    root = root.resolve()
    train = audit_split(root, "train", train_metadata)
    test = audit_split(root, "test", test_metadata)

    train_ids = train.pop("_client_ids")
    test_ids = test.pop("_client_ids")
    if train["client_id_column_present"] and test["client_id_column_present"]:
        overlap = sorted(train_ids & test_ids)
        if not train_ids or not test_ids:
            speaker_check = "not_assessable_client_ids_empty_in_one_or_both_splits"
        else:
            speaker_check = "overlap_found" if overlap else "no_overlap_in_supplied_client_ids"
    else:
        overlap = []
        speaker_check = "not_assessable_client_id_column_missing"

    structural_errors = []
    for split_report in (train, test):
        if split_report["matched_nonempty_audio"] == 0:
            structural_errors.append(f"{split_report['split']}: no matched audio")
        if split_report["empty_audio_file_count"]:
            structural_errors.append(f"{split_report['split']}: empty audio files")
        if split_report["duplicate_metadata_path_count"]:
            structural_errors.append(f"{split_report['split']}: duplicate metadata paths")
        if split_report["blank_transcript_rows"]:
            structural_errors.append(f"{split_report['split']}: blank transcripts")
    if overlap:
        structural_errors.append("speaker IDs overlap across train/test")

    return {
        "status": "AUDIT_ONLY_NOT_APPROVED",
        "candidate_only": True,
        "training_permitted": False,
        "evaluation_permitted": False,
        "source_repository": "dhruvkys/hi-asr-1k",
        "source_revision": revision,
        "task": "Hindi ASR only; not general language-model pretraining",
        "speaker_leakage_check": speaker_check,
        "train_test_speaker_overlap_count": len(overlap),
        "train_test_speaker_overlap_examples": overlap[:20],
        "structural_errors": structural_errors,
        "review_warnings": [
            f"{split['split']}: {split['metadata_paths_without_audio_count']} metadata path(s) have no bundled audio; these may be reference-only rows and must not be used as audio examples"
            for split in (train, test)
            if split["metadata_paths_without_audio_count"]
        ],
        "train": train,
        "test": test,
        "legal_privacy_consent_and_human_quality_review": "REQUIRED_NOT_PERFORMED",
        "source_lineage_and_upstream_release_verification": "REQUIRED_NOT_PERFORMED",
        "note": "File hashes prove artifact identity only; they do not grant rights or establish consent.",
    }



def write_report(output_path: Path, report: dict) -> None:
    """Create a new audit report without overwriting an existing path."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("x", encoding="utf-8", newline="\n") as output_file:
        json.dump(report, output_file, ensure_ascii=False, indent=2, sort_keys=True)
        output_file.write("\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="Local snapshot root containing train/ and test/")
    parser.add_argument("--revision", required=True, help="Full immutable Hugging Face commit SHA")
    parser.add_argument("--train-metadata", default="metadata.tsv")
    parser.add_argument("--test-metadata", default="metadata.csv", help="TSV content is expected even if named .csv")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = audit(args.root, args.revision, args.train_metadata, args.test_metadata)
        write_report(args.output, report)
    except (OSError, UnicodeError, ValueError, csv.Error) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    print(json.dumps({
        "status": report["status"],
        "candidate_only": True,
        "training_permitted": False,
        "evaluation_permitted": False,
        "structural_errors": report["structural_errors"],
        "speaker_leakage_check": report["speaker_leakage_check"],
        "report": str(args.output),
    }, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
