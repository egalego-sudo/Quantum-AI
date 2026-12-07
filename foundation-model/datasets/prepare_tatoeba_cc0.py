#!/usr/bin/env python3
"""Prepare a Tatoeba CC0-only Hindi/English draft; never emits approved training data.

Inputs must be locally obtained, pinned Tatoeba CC0 sentence TSV and links TSV.
The tool deliberately accepts no general sentences export and marks every record
not_permitted. It does not establish consent, privacy, translation quality, or
legal suitability; human review is still required.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Iterable

LANGS = {"eng", "hin"}
SCHEMA = ("sentence_id", "language", "text", "last_modified")


def read_sentences(path: Path) -> dict[str, dict[str, str]]:
    rows: dict[str, dict[str, str]] = {}
    with path.open("r", encoding="utf-8", newline="") as handle:
        for line_no, raw in enumerate(handle, 1):
            fields = raw.rstrip("\r\n").split("\t", 3)
            if len(fields) != 4:
                raise ValueError(f"sentences line {line_no}: expected 4 tab-separated fields")
            sentence_id, language, text, modified = fields
            if not sentence_id.isdecimal() or not text.strip():
                raise ValueError(f"sentences line {line_no}: invalid id or empty text")
            if language not in LANGS:
                continue
            if sentence_id in rows:
                raise ValueError(f"sentences line {line_no}: duplicate sentence id {sentence_id}")
            rows[sentence_id] = {
                "sentence_id": sentence_id,
                "language": language,
                "text": text,
                "last_modified": modified,
            }
    return rows


def read_components(path: Path, sentence_ids: set[str]) -> list[list[str]]:
    graph: dict[str, set[str]] = {sid: set() for sid in sentence_ids}
    with path.open("r", encoding="utf-8", newline="") as handle:
        for line_no, raw in enumerate(handle, 1):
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


def split_for_group(ids: list[str]) -> str:
    # Deterministic group-level split; linked translations cannot cross splits.
    digest = hashlib.sha256(("tatoeba-cc0-v1:" + ",".join(ids)).encode()).digest()
    bucket = int.from_bytes(digest[:8], "big") % 100
    return "test" if bucket < 10 else "validation" if bucket < 20 else "train"


def prepare(sentences_path: Path, links_path: Path, output_path: Path) -> dict[str, int]:
    sentences = read_sentences(sentences_path)
    groups = read_components(links_path, set(sentences))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    counts = {"sentences": 0, "link_components_for_split_only": 0, "unlinked_sentences": 0}
    with output_path.open("w", encoding="utf-8", newline="\n") as out:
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
                    "source_sentence_ids": group,
                    "link_component_sha256": group_id,\n                    "link_component_used_for_split_only": True,\n                    "parallel_pair_eligible": False,\n                    "license_pair_review_required": True,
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
                        help="Extracted sentences_CC0.tsv only; never the general sentences export")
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
