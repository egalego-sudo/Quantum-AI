#!/usr/bin/env python3
"""Audit an extracted official Common Voice Scripted Speech release (audit only).

The caller must obtain the archive through Mozilla Data Collective, extract it
safely, and supply the exact dataset ID/version. This tool hashes the archive
and matched clips, checks train/dev/test TSV integrity and speaker separation,
and never approves data or prints transcript/audio contents.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import stat
import re
import sys
import tarfile
from pathlib import Path, PurePosixPath

SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
SPLITS = ("train", "dev", "test")


def sha256_file(path: Path) -> str:
    """Hash one no-follow regular-file descriptor and reject concurrent mutation."""
    import os
    import stat

    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError("artifact must be a regular file")
        digest = hashlib.sha256()
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
        after = os.fstat(handle.fileno())
        identity = lambda item: (
            item.st_dev, item.st_ino, item.st_size,
            item.st_mtime_ns, item.st_ctime_ns,
        )
        if identity(before) != identity(after):
            raise ValueError("artifact changed while its SHA-256 was being computed")
        return digest.hexdigest()


def _read_regular_metadata(path: Path) -> tuple[list[dict[str, str]], tuple[int, str]]:
    """Parse and hash one stable no-follow metadata snapshot.

    The returned identity is the exact byte sequence parsed. Archive binding
    must compare against this snapshot rather than reopening the path later.
    """
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError(f"split metadata must be a regular file: {path.name}")
        chunks = []
        digest = hashlib.sha256()
        while True:
            chunk = handle.read(1024 * 1024)
            if not chunk:
                break
            chunks.append(chunk)
            digest.update(chunk)
        after = os.fstat(handle.fileno())
        identity = lambda item: (
            item.st_dev, item.st_ino, item.st_size,
            item.st_mtime_ns, item.st_ctime_ns,
        )
        if identity(before) != identity(after):
            raise ValueError(f"split metadata changed while being audited: {path.name}")
    try:
        content = b"".join(chunks).decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError(f"split metadata is not valid UTF-8: {path.name}") from exc
    reader = csv.DictReader(io.StringIO(content, newline=""), delimiter="\t")
    fields = set(reader.fieldnames or [])
    required = {"path", "sentence", "client_id"}
    if not required.issubset(fields):
        raise ValueError(f"{path.name}: required columns missing: {sorted(required - fields)}")
    return list(reader), (after.st_size, digest.hexdigest())

def _hash_clip(root: Path, name: str) -> tuple[int, str]:
    """Open a clip without following a final symlink and hash the opened file."""
    import os
    import stat

    clips_dir = root / "clips"
    if clips_dir.is_symlink() or not clips_dir.is_dir():
        raise ValueError("clips directory must be a real directory")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(clips_dir / name, flags)
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError("audio clip must be a regular file")
        # Hash even zero-byte files through the same descriptor and perform
        # the post-read identity check. Returning early for an empty file
        # would skip mutation detection for that edge case.
        digest = hashlib.sha256()
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
        after = os.fstat(handle.fileno())
        identity = lambda item: (
            item.st_dev, item.st_ino, item.st_size,
            item.st_mtime_ns, item.st_ctime_ns,
        )
        if identity(before) != identity(after):
            raise ValueError("audio clip changed while it was being audited")
        return after.st_size, digest.hexdigest()


def _clip_path(root: Path, relative: str) -> Path:
    if not relative or not relative.strip():
        raise ValueError("metadata contains an empty clip path")
    posix = PurePosixPath(relative)
    if "\\" in relative or posix.is_absolute() or any(part in {"", ".", ".."} for part in posix.parts):
        raise ValueError("metadata contains an unsafe clip path")
    if len(posix.parts) != 1 or posix.suffix.lower() != ".mp3":
        raise ValueError("Common Voice path must be a clip filename ending in .mp3")
    clips_source = root / "clips"
    if clips_source.is_symlink():
        raise ValueError("clips directory must not be a symlink")
    clips = clips_source.resolve()
    candidate_source = clips / posix.name
    if candidate_source.is_symlink():
        raise ValueError("audio clip must not be a symlink")
    candidate = candidate_source.resolve()
    if candidate.parent != clips:
        raise ValueError("clip path escapes the clips directory")
    return candidate


def audit_split(root: Path, split: str) -> dict:
    metadata = root / f"{split}.tsv"
    if metadata.is_symlink():
        raise ValueError(f"split metadata must not be a symlink: {metadata.name}")
    if not metadata.is_file():
        raise ValueError(f"missing split metadata: {metadata.name}")
    rows, metadata_identity = _read_regular_metadata(metadata)

    seen: set[str] = set()
    speakers: set[str] = set()
    matched = []
    missing = []
    empty_audio = []
    duplicates = []
    blank_transcripts = 0
    blank_speaker_rows = 0
    for line, row in enumerate(rows, 2):
        name = (row.get("path") or "").strip()
        # Count row-level transcript/speaker metadata before duplicate-path
        # handling: a repeated path can still carry a distinct client_id, and
        # dropping it here could conceal a cross-split speaker overlap.
        if not (row.get("sentence") or "").strip():
            blank_transcripts += 1
        client_id = (row.get("client_id") or "").strip()
        if client_id:
            speakers.add(client_id)
        else:
            blank_speaker_rows += 1
        if name in seen:
            duplicates.append(line)
            continue
        seen.add(name)
        clip = _clip_path(root, name)
        try:
            clip_size, clip_hash = _hash_clip(root, name)
        except FileNotFoundError:
            missing.append(name)
            continue
        if clip_size == 0:
            empty_audio.append(name)
            continue
        matched.append({
            "path": f"clips/{name}",
            "size_bytes": clip_size,
            "sha256": clip_hash,
        })

    aggregate = hashlib.sha256()
    for item in sorted(matched, key=lambda entry: entry["path"]):
        aggregate.update(item["path"].encode("utf-8"))
        aggregate.update(b"\0")
        aggregate.update(item["sha256"].encode("ascii"))
        aggregate.update(b"\n")
    return {
        "split": split,
        "_metadata_identity": metadata_identity,
        "metadata_rows": len(rows),
        "unique_clip_paths": len(seen),
        "matched_nonempty_audio": len(matched),
        "missing_audio_count": len(missing),
        "missing_audio_examples": missing[:20],
        "empty_audio_count": len(empty_audio),
        "empty_audio_examples": empty_audio[:20],
        "duplicate_path_count": len(duplicates),
        "duplicate_line_examples": duplicates[:20],
        "blank_transcript_rows": blank_transcripts,
        "speaker_id_rows_missing": blank_speaker_rows,
        "distinct_speaker_ids": len(speakers),
        "matched_audio_total_bytes": sum(item["size_bytes"] for item in matched),
        "matched_audio_manifest_sha256": aggregate.hexdigest(),
        "file_hashes": matched,
        "_speaker_ids": speakers,
    }


def _verify_archive_binding(archive: Path, root: Path, reports: list[dict]) -> dict:
    """Verify audited files and archive digest through one stable archive descriptor.

    Hashing and TAR streaming use the same no-follow descriptor. A second hash
    after streaming ensures the bytes parsed are the bytes whose digest is
    reported, even if the pathname is replaced while the audit is running.
    """
    expected: dict[str, tuple[int, str]] = {}
    for report in reports:
        expected[report["split"] + ".tsv"] = report["_metadata_identity"]
        for item in report["file_hashes"]:
            expected[item["path"]] = (item["size_bytes"], item["sha256"])

    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    try:
        descriptor = os.open(archive, flags)
        with os.fdopen(descriptor, "rb") as handle:
            before = os.fstat(handle.fileno())
            if not stat.S_ISREG(before.st_mode):
                raise ValueError("source archive must be a regular file")

            def hash_open_archive() -> str:
                digest = hashlib.sha256()
                handle.seek(0)
                for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                    digest.update(chunk)
                return digest.hexdigest()

            archive_hash = hash_open_archive()
            after_hash = os.fstat(handle.fileno())
            identity = lambda item: (
                item.st_dev, item.st_ino, item.st_size,
                item.st_mtime_ns, item.st_ctime_ns,
            )
            if identity(before) != identity(after_hash):
                raise ValueError("source archive changed while its SHA-256 was being computed")

            archive_entries: dict[str, tuple[int, str]] = {}
            try:
                handle.seek(0)
                with tarfile.open(fileobj=handle, mode="r|gz") as tar:
                    for member in tar:
                        member_path = PurePosixPath(member.name)
                        if member_path.is_absolute() or ".." in member_path.parts:
                            raise ValueError(f"unsafe path in source archive: {member.name!r}")
                        normalized = member_path.as_posix()
                        if member.isdir():
                            continue
                        if not member.isfile():
                            raise ValueError(f"non-regular entry in source archive: {member.name!r}")
                        if normalized in archive_entries:
                            raise ValueError(f"duplicate path in source archive: {normalized}")
                        source = tar.extractfile(member)
                        if source is None:
                            raise ValueError(f"cannot read regular archive member: {normalized}")
                        digest = hashlib.sha256()
                        size = 0
                        with source:
                            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                                size += len(chunk)
                                digest.update(chunk)
                        archive_entries[normalized] = (size, digest.hexdigest())
            except tarfile.TarError as exc:
                raise ValueError(f"cannot safely read source archive: {exc}") from exc

            after_stream = os.fstat(handle.fileno())
            second_hash = hash_open_archive()
            after_second_hash = os.fstat(handle.fileno())
            if (
                identity(before) != identity(after_stream)
                or identity(after_stream) != identity(after_second_hash)
                or second_hash != archive_hash
            ):
                raise ValueError("source archive changed while it was being audited")

            root_candidates = []
            for split in SPLITS:
                candidates = {
                    str(PurePosixPath(name).parent)
                    for name in archive_entries
                    if PurePosixPath(name).name == f"{split}.tsv"
                }
                root_candidates.append(candidates)
            common_roots = set.intersection(*root_candidates) if root_candidates else set()
            if len(common_roots) != 1:
                raise ValueError("source archive must contain exactly one common train/dev/test metadata root")
            archive_root = next(iter(common_roots))

            verified = 0
            for relative, extracted_identity in expected.items():
                member_name = (PurePosixPath(archive_root) / PurePosixPath(relative)).as_posix()
                archive_identity = archive_entries.get(member_name)
                if archive_identity is None:
                    raise ValueError(f"audited extracted file is absent from source archive: {relative}")
                if archive_identity != extracted_identity:
                    raise ValueError(f"extracted file does not match source archive member: {relative}")
                verified += 1

            return {
                "status": "VERIFIED_FOR_AUDITED_FILES",
                "archive_root": archive_root,
                "verified_metadata_and_audio_files": verified,
                "missing_referenced_audio_count": sum(report["missing_audio_count"] for report in reports),
                "archive_sha256": archive_hash,
                "archive_size_bytes": before.st_size,
            }
    except OSError as exc:
        raise ValueError(f"cannot safely read source archive: {exc}") from exc


def audit(archive: Path, root: Path, dataset_id: str, version: str,
          locale: str = "hi", expected_sha256: str | None = None) -> dict:
    if not dataset_id.strip():
        raise ValueError("exact Mozilla Data Collective dataset ID is required")
    if not version.strip():
        raise ValueError("exact dataset version is required")
    if locale != "hi":
        raise ValueError("this first audit implementation is restricted to locale hi")
    # Check the original path before resolve(): resolving first follows a
    # symlink and would hide that the caller supplied a link rather than the
    # original downloaded archive.
    if archive.is_symlink():
        raise ValueError("archive must not be a symlink")
    if root.is_symlink():
        raise ValueError("extracted locale root must not be a symlink")
    archive = archive.resolve()
    root = root.resolve()
    if not archive.is_file():
        raise ValueError("downloaded archive must be a regular file")
    if (root / "clips").is_symlink() or not (root / "clips").is_dir():
        raise ValueError("extracted locale root must contain clips/")
    if expected_sha256 is not None and not SHA256_RE.fullmatch(expected_sha256):
        raise ValueError("expected archive SHA-256 must be 64 lowercase hex characters")

    reports = [audit_split(root, split) for split in SPLITS]
    archive_binding = _verify_archive_binding(archive, root, reports)
    archive_hash = archive_binding["archive_sha256"]
    if expected_sha256 is not None and archive_hash != expected_sha256:
        raise ValueError("downloaded archive SHA-256 does not match the supplied official checksum")
    # Internal snapshot identities are used only for archive binding and are
    # deliberately excluded from the public audit report.
    for report in reports:
        report.pop("_metadata_identity", None)
    speaker_sets = {report["split"]: report.pop("_speaker_ids") for report in reports}
    missing_speaker_ids = any(report["speaker_id_rows_missing"] for report in reports)
    overlap_pairs = []
    for index, left in enumerate(SPLITS):
        for right in SPLITS[index + 1:]:
            overlap_pairs.extend((left, right, speaker) for speaker in sorted(
                speaker_sets[left] & speaker_sets[right]
            ))
    if missing_speaker_ids:
        speaker_check = "not_assessable_some_client_ids_missing"
    elif overlap_pairs:
        speaker_check = "overlap_found"
    else:
        speaker_check = "no_overlap_in_supplied_client_ids"

    structural_errors = []
    for report in reports:
        split = report["split"]
        if report["matched_nonempty_audio"] == 0:
            structural_errors.append(f"{split}: no matched non-empty audio")
        for key, label in (
            ("missing_audio_count", "metadata references missing audio"),
            ("empty_audio_count", "zero-byte audio"),
            ("duplicate_path_count", "duplicate clip paths"),
            ("blank_transcript_rows", "blank transcripts"),
        ):
            if report[key]:
                structural_errors.append(f"{split}: {label}")
    if overlap_pairs:
        structural_errors.append("speaker IDs overlap across train/dev/test")

    return {
        "status": "AUDIT_ONLY_NOT_APPROVED",
        "candidate_only": True,
        "training_permitted": False,
        "evaluation_permitted": False,
        "source": "Mozilla Data Collective",
        "dataset_id": dataset_id,
        "dataset_version": version,
        "locale": locale,
        "task": "ASR only; not general language-model pretraining",
        "archive": {
            "filename": archive.name,
            "size_bytes": archive_binding["archive_size_bytes"],
            "computed_sha256": archive_hash,
            "official_checksum_supplied": expected_sha256 is not None,
            "official_checksum_verified": expected_sha256 is not None and archive_hash == expected_sha256,
        },
        "archive_to_extracted_tree_binding": archive_binding,
        "speaker_leakage_check": speaker_check,
        "speaker_overlap_count": len(overlap_pairs),
        "speaker_overlap_examples": [
            {"left_split": left, "right_split": right}
            for left, right, _speaker in overlap_pairs[:20]
        ],
        "structural_errors": structural_errors,
        "splits": reports,
        "legal_privacy_consent_and_human_quality_review": "REQUIRED_NOT_PERFORMED",
        "note": "Hashes identify downloaded bytes; they do not establish rights, consent, privacy compliance, or transcript correctness. Never attempt to identify speakers.",
    }



def write_report(output_path: Path, report: dict) -> None:
    """Create a new audit report without overwriting an existing path."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("x", encoding="utf-8", newline="\n") as output_file:
        json.dump(report, output_file, ensure_ascii=False, indent=2, sort_keys=True)
        output_file.write("\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True, help="Original MDC .tar.gz file")
    parser.add_argument("--root", type=Path, required=True, help="Safely extracted locale directory containing clips/ and train/dev/test.tsv")
    parser.add_argument("--dataset-id", required=True, help="Exact dataset ID shown by Mozilla Data Collective")
    parser.add_argument("--version", required=True, help="Exact MDC/Common Voice release version")
    parser.add_argument("--locale", default="hi")
    parser.add_argument("--expected-sha256", help="Official catalog checksum, if published")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = audit(args.archive, args.root, args.dataset_id, args.version,
                       args.locale, args.expected_sha256)
        write_report(args.output, report)
    except (OSError, UnicodeError, ValueError, csv.Error) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    print(json.dumps({
        "status": report["status"],
        "candidate_only": True,
        "training_permitted": False,
        "evaluation_permitted": False,
        "archive_sha256": report["archive"]["computed_sha256"],
        "speaker_leakage_check": report["speaker_leakage_check"],
        "structural_errors": report["structural_errors"],
        "report": str(args.output),
    }, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
