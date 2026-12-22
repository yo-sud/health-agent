"""BPE (Byte-Pair Encoding) entrenado desde cero sobre el corpus, sin dependencias externas."""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

PAD = "<pad>"
BOS = "<bos>"
EOS = "<eos>"
UNK = "<unk>"
SPECIALS = [PAD, BOS, EOS, UNK]
BOUNDARY = "\u0120"  # marca de inicio de palabra (Ġ)


def _normalize(text: str) -> str:
    text = (text or "").lower()
    text = re.sub(r"\s+", " ", text).strip()
    return text.replace(" ", BOUNDARY)


def _word_pieces(text: str) -> list[tuple[str, ...]]:
    norm = _normalize(text)
    if not norm:
        return []
    return [tuple(BOUNDARY + w) for w in norm.split(BOUNDARY) if w]


class BPETokenizer:
    def __init__(self, vocab: dict[str, int], merges: list[tuple[str, str]]):
        self.vocab = vocab
        self.merges = merges
        self.ranks = {pair: i for i, pair in enumerate(merges)}
        self.id_to_token = {i: t for t, i in vocab.items()}

    @property
    def vocab_size(self) -> int:
        return len(self.vocab)

    @classmethod
    def train(cls, corpus: str, vocab_size: int = 2048) -> "BPETokenizer":
        # Frecuencias de palabras: entrena BPE sobre tokens unicos (rapido incluso con corpus grande).
        words: Counter[tuple[str, ...]] = Counter()
        for w in _word_pieces(corpus):
            words[w] += 1

        base_chars = sorted({ch for w in words for ch in w})
        vocab_tokens = list(SPECIALS) + base_chars
        merges: list[tuple[str, str]] = []

        while len(vocab_tokens) < vocab_size:
            pair_counts: Counter[tuple[str, str]] = Counter()
            for word, freq in words.items():
                for a, b in zip(word, word[1:]):
                    pair_counts[(a, b)] += freq
            if not pair_counts:
                break
            best = max(pair_counts, key=lambda p: (pair_counts[p], -merges.count(p)))
            a, b = best
            merged = a + b
            merges.append((a, b))
            vocab_tokens.append(merged)

            new_words: Counter[tuple[str, ...]] = Counter()
            for word, freq in words.items():
                i = 0
                out = []
                while i < len(word):
                    if i + 1 < len(word) and (word[i], word[i + 1]) == best:
                        out.append(merged)
                        i += 2
                    else:
                        out.append(word[i])
                        i += 1
                new_words[tuple(out)] += freq
            words = new_words

        vocab = {tok: i for i, tok in enumerate(vocab_tokens)}
        return cls(vocab, merges)

    def _bpe_word(self, word: tuple[str, ...]) -> list[str]:
        parts = list(word)
        while len(parts) > 1:
            best_rank = None
            best_idx = -1
            for i in range(len(parts) - 1):
                r = self.ranks.get((parts[i], parts[i + 1]))
                if r is not None and (best_rank is None or r < best_rank):
                    best_rank = r
                    best_idx = i
            if best_idx < 0:
                break
            parts[best_idx : best_idx + 2] = [parts[best_idx] + parts[best_idx + 1]]
        return parts

    def encode(self, text: str, *, bos: bool = False, eos: bool = False) -> list[int]:
        ids = [self.vocab[BOS]] if bos else []
        for word in _word_pieces(text):
            for piece in self._bpe_word(word):
                ids.append(self.vocab.get(piece, self.vocab[UNK]))
        if eos:
            ids.append(self.vocab[EOS])
        return ids

    def decode(self, ids: list[int], *, skip_specials: bool = True) -> str:
        tokens = []
        for i in ids:
            tok = self.id_to_token.get(int(i), UNK)
            if skip_specials and tok in SPECIALS:
                continue
            tokens.append(tok)
        return "".join(tokens).replace(BOUNDARY, " ").strip()

    def save(self, path: Path | str) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(
            json.dumps({"vocab": self.vocab, "merges": [list(m) for m in self.merges]}, ensure_ascii=False),
            encoding="utf-8",
        )

    @classmethod
    def load(cls, path: Path | str) -> "BPETokenizer":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls(data["vocab"], [tuple(m) for m in data["merges"]])
