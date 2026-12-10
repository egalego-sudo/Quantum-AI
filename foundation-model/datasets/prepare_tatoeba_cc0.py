#!/usr/bin/env python3
"""Prepare a Tatoeba CC0-only Hindi/English draft; never emits approved training data.

Inputs are expected to be a locally obtained, pinned Tatoeba CC0 sentence TSV
and matching links TSV. The tool cannot independently prove source provenance
or license; every record is therefore marked not_permitted. It does not establish
consent, privacy, translation quality, or legal suitability; human review is required.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import stat
import sys
from pathlib import Path

LANGS = {"eng", "hin"}


def _read_source_artifact(path: Path, label: str) -> tuple[str, str]:
    """Read and hash the exact same no-follow regular-file byte snapshot."""
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as handle:
        before = os.fstat(handle.fileno())
        if not stat.S_ISREG(before.st_mode):
            raise ValueError(f"{label} input must be a regular file")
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
            raise ValueError(f"{label} input changed while being read")
    try:
        content = b"".join(chunks).decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError(f"{label} input is not valid UTF-8") from exc
    return content, digest.hexdigest()


def _validate_paths(sentences_path: Path, links_path: Path, output_path: Path) -> None:
    for label, path in (("CC0 sentences", sentences_path), ("links", links_path)):
        if path.is_symlink():
            raise ValueError(f"{label} input must not be a symlink")
        if not path.is_file():
            raise ValueError(f"{label} input must be a regular file")
    if output_path.is_symlink():
        raise ValueError("output must not be a symlink")
    sentence_real = sentences_path.resolve()
    links_real = links_path.resolve()
    output_real = output_path.resolve()
    if sentence_real == links_real:
        raise ValueError("sentences and links inputs must be different files")
    if output_real in {sentence_real, links_real}:
        raise ValueError("output path must be different from both source inputs")
    if output_path.exists():
        if not output_path.is_file():
            raise ValueError("existing output must be a regular file")
        if output_path.samefile(sentences_path) or output_path.samefile(links_path):
            raise ValueError("output must not alias either source input")


def _parse_sentences(text: str) -> dict[str, dict[str, str]]:
    rows: dict[str, dict[str, str]] = {}
    seen_ids: set[str] = set()
    for line_no, raw in enumerate(io.StringIO(text, newline=""), 1):
        fields = raw.rstrip("\r\n").split("\t", 3)
        if len(fields) != 4:
            raise ValueError(f"sentences line {line_no}: expected 4 tab-separated fields")
        sentence_id, language, text_value, modified = fields
        if not sentence_id.isdecimal() or not text_value.strip():
            raise ValueError(f"sentences line {line_no}: invalid id or empty text")
        if sentence_id in seen_ids:
            raise ValueError(f"sentences line {line_no}: duplicate sentence id {sentence_id}")
        seen_ids.add(sentence_id)
        if language not in LANGS:
            continue
        rows[sentence_id] = {
            "sentence_id": sentence_id,
            "language": language,
            "text": text_value,
            "last_modified": modified,
        }
    return rows


def read_sentences(path: Path) -> dict[str, dict[str, str]]:
    """Read sentences through the same no-follow, mutation-checked snapshot reader."""
    text, _ = _read_source_artifact(path, "CC0 sentences")
    return _parse_sentences(text)


def _parse_components(text: str, sentence_ids: set[str]) -> list[list[str]]:
    graph: dict[str, set[str]] = {sid: set() for sid in sentence_ids}
    for line_no, raw in enumerate(io.StringIO(text, newline=""), 1):
        fields = raw.rstrip("\r\n").split("\t")
        if len(fields) != 2:
            raise ValueError(f"links line {line_no}: expected 2 tab-separated fields")
        left, right = fields
        if left == right:
            continue
        if left in graph and right in graph:
            graph[left].add(right)
            graph[right].add(left)
    seen: set[str] = set()
    groups: list[list[str]] = []
    for start in sorted(graph, key=int):
        if start in seen:
            continue
        stack, component = [start], []
        seen.add(start)
        while stack:
            current = stack.pop()
            component.append(current)
            for neighbor in sorted(graph[current], key=int, reverse=True):
                if neighbor not in seen:
                    seen.add(neighbor)
                    stack.append(neighbor)
        groups.append(sorted(component, key=int))
    return groups


def read_components(path: Path, sentence_ids: set[str]) -> list[list[str]]:
    """Read links through the same no-follow, mutation-checked snapshot reader."""
    text, _ = _read_source_artifact(path, "links")
    return _parse_components(text, sentence_ids)


def split_for_group(ids: list[str]) -> str:
    # Deterministic group-level split; linked translations cannot cross splits.
    digest = hashlib.sha256(("tatoeba-cc0-v1:" + ",".join(ids)).encode()).digest()
    bucket = int.from_bytes(digest[:8], "big") % 100
    return "test" if bucket < 10 else "validation" if bucket < 20 else "train"


def prepare(sentences_path: Path, links_path: Path, output_path: Path) -> dict[str, object]:
    _validate_paths(sentences_path, links_path, output_path)
    sentences_text, sentences_hash = _read_source_artifact(sentences_path, "CC0 sentences")
    links_text, links_hash = _read_source_artifact(links_path, "links")
    source_artifacts = {
        "sentences_cc0": {
            "filename": sentences_path.name,
            "sha256": sentences_hash,
        },
        "links": {
            "filename": links_path.name,
            "sha256": links_hash,
        },
    }
    # Parse the exact immutable text snapshots whose bytes were hashed above;
    # reopening either path here would create a hash/parse provenance race.
    sentences = _parse_sentences(sentences_text)
    groups = _parse_components(links_text, set(sentences))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    counts: dict[str, object] = {
        "sentences": 0,
        "link_components_for_split_only": 0,
        "unlinked_sentences": 0,
        "source_artifacts": source_artifacts,
    }
    # Exclusive creation prevents clobbering an existing file, including a file created
    # after path validation (TOCTOU). Operators must choose a fresh output path.
    with output_path.open("x", encoding="utf-8", newline="\n") as out:
        for group in groups:
            has_links = len(group) > 1
            if has_links:
                # Link edges are used only to keep related IDs in one split.
                # They are never treated as license evidence or parallel pairs.
                counts["link_components_for_split_only"] += 1
            else:
                counts["unlinked_sentences"] += len(group)
            split = split_for_group(group)
            group_id = hashlib.sha256(",".join(group).encode()).hexdigest()
            for sid in group:
                record = dict(sentences[sid])
                record.update({
                    "source": "Tatoeba CC0 sentence export",
                    "source_artifacts": source_artifacts,
                    "source_sentence_ids": group,
                    "link_component_sha256": group_id,
                    "link_component_used_for_split_only": True,
                    "parallel_pair_eligible": False,
                    "license_pair_review_required": True,
                    "split": split,
                    "review_status": "pending",
                    "usage": "not_permitted",
                    "human_quality_review_required": True,
                    "privacy_review_required": True,
                })
                out.write(json.dumps(record, ensure_ascii=False, sort_keys=True) + "\n")
                counts["sentences"] += 1
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cc0-sentences-tsv", type=Path, required=True,
                        help="Operator-supplied extracted sentences_CC0.tsv; provenance is not independently verified")
    parser.add_argument("--links-tsv", type=Path, required=True,
                        help="Extracted links.tsv from the same pinned export date")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        counts = prepare(args.cc0_sentences_tsv, args.links_tsv, args.output)
    except (OSError, UnicodeError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    print(json.dumps({"status": "DRAFT_ONLY_NOT_PERMITTED", **counts}, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
