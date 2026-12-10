"""Validation helpers for recursively preserved alignment-data provenance."""
from __future__ import annotations


def validate_alignment_provenance_separation(
    alignment: object, test_dataset_id: str, test_sha256: str, benchmark_label: str
) -> None:
    """Reject malformed or reused dataset artifacts anywhere in chained alignment lineage."""
    if alignment is None:
        return
    if not isinstance(alignment, dict):
        raise ValueError("checkpoint alignment provenance is invalid; final evaluation is refused")

    def walk(value: object, path: str) -> None:
        if isinstance(value, dict):
            has_id = "id" in value
            has_hash = "sha256" in value
            if has_id or has_hash:
                artifact_id = value.get("id")
                digest = value.get("sha256")
                if (
                    not isinstance(artifact_id, str) or not artifact_id
                    or not isinstance(digest, str) or len(digest) != 64
                    or any(char not in "0123456789abcdef" for char in digest)
                ):
                    raise ValueError(f"checkpoint alignment provenance {path} is invalid")
                if artifact_id == test_dataset_id or digest == test_sha256:
                    raise ValueError(
                        f"{benchmark_label} corpus must be distinct from checkpoint alignment {path}"
                    )
            for key, child in value.items():
                walk(child, f"{path}.{key}" if path else key)
        elif isinstance(value, list):
            for index, child in enumerate(value):
                walk(child, f"{path}[{index}]")

    walk(alignment, "alignment")
