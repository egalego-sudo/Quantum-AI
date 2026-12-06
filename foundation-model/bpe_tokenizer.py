"""Deterministic byte-pair tokenizer for QUANTUM AI research experiments.

The tokenizer starts from all 256 UTF-8 bytes, so every Unicode string is
representable without an unknown-token fallback. Training is intended for
small, reviewed corpora; it is not a claim of production-grade tokenization.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable


class BytePairTokenizer:
    PAD_ID = 0
    BOS_ID = 1
    EOS_ID = 2
    BYTE_OFFSET = 3
    FORMAT = "quantum-bpe-v1"

    def __init__(self, merges: list[tuple[int, int]] | None = None) -> None:
        self.merges = list(merges or [])
        self.token_bytes: list[bytes] = [b"", b"", b""] + [bytes([i]) for i in range(256)]
        for left, right in self.merges:
            if left < 3 or right < 3 or left >= len(self.token_bytes) or right >= len(self.token_bytes):
                raise ValueError("merge references a token that does not exist yet")
            self.token_bytes.append(self.token_bytes[left] + self.token_bytes[right])

    @property
    def vocab_size(self) -> int:
        return len(self.token_bytes)

    @staticmethod
    def _merge_pair(sequence: list[int], pair: tuple[int, int], new_id: int) -> list[int]:
        merged: list[int] = []
        index = 0
        while index < len(sequence):
            if index + 1 < len(sequence) and (sequence[index], sequence[index + 1]) == pair:
                merged.append(new_id)
                index += 2
            else:
                merged.append(sequence[index])
                index += 1
        return merged

    @classmethod
    def train(
        cls,
        texts: Iterable[str],
        *,
        vocab_size: int = 512,
        min_frequency: int = 2,
    ) -> "BytePairTokenizer":
        if type(vocab_size) is not int or vocab_size < 259:
            raise ValueError("vocab_size must be an integer >= 259")
        if type(min_frequency) is not int or min_frequency < 2:
            raise ValueError("min_frequency must be an integer >= 2")
        sequences = [[byte + cls.BYTE_OFFSET for byte in text.encode("utf-8")] for text in texts]
        if not any(sequences):
            raise ValueError("at least one non-empty training document is required")

        merges: list[tuple[int, int]] = []
        while 259 + len(merges) < vocab_size:
            counts: dict[tuple[int, int], int] = {}
            for sequence in sequences:
                for pair in zip(sequence, sequence[1:]):
                    counts[pair] = counts.get(pair, 0) + 1
            if not counts:
                break
            best_pair, frequency = min(counts.items(), key=lambda item: (-item[1], item[0]))
            if frequency < min_frequency:
                break
            new_id = 259 + len(merges)
            sequences = [cls._merge_pair(sequence, best_pair, new_id) for sequence in sequences]
            merges.append(best_pair)
        return cls(merges)

    def encode(self, text: str, *, add_bos: bool = True, add_eos: bool = False) -> list[int]:
        if not isinstance(text, str):
            raise TypeError("text must be a string")
        ids = [byte + self.BYTE_OFFSET for byte in text.encode("utf-8")]
        for merge_index, pair in enumerate(self.merges):
            ids = self._merge_pair(ids, pair, 259 + merge_index)
        if add_bos:
            ids.insert(0, self.BOS_ID)
        if add_eos:
            ids.append(self.EOS_ID)
        return ids

    def decode(self, ids: Iterable[int]) -> str:
        raw = bytearray()
        for token in ids:
            if type(token) is not int or token < 0 or token >= self.vocab_size:
                raise ValueError("token id is outside the tokenizer vocabulary")
            if token >= self.BYTE_OFFSET:
                raw.extend(self.token_bytes[token])
        return raw.decode("utf-8", errors="replace")

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "format": self.FORMAT,
            "merges": [list(pair) for pair in self.merges],
            "vocab_size": self.vocab_size,
        }
        temporary = target.with_suffix(target.suffix + ".tmp")
        temporary.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
        temporary.replace(target)

    @classmethod
    def load(cls, path: str | Path) -> "BytePairTokenizer":
        try:
            payload = json.loads(Path(path).read_text(encoding="utf-8"))
        except (OSError, UnicodeError, json.JSONDecodeError) as exc:
            raise ValueError("tokenizer file is unreadable or invalid JSON") from exc
        if not isinstance(payload, dict) or payload.get("format") != cls.FORMAT:
            raise ValueError("unsupported tokenizer format")
        raw_merges = payload.get("merges")
        if not isinstance(raw_merges, list) or len(raw_merges) > 1_000_000:
            raise ValueError("tokenizer merges are invalid")
        merges: list[tuple[int, int]] = []
        for item in raw_merges:
            if (not isinstance(item, list) or len(item) != 2
                    or any(type(value) is not int for value in item)):
                raise ValueError("tokenizer merge entry is invalid")
            merges.append((item[0], item[1]))
        tokenizer = cls(merges)
        if payload.get("vocab_size") != tokenizer.vocab_size:
            raise ValueError("tokenizer vocabulary size does not match its merges")
        return tokenizer
