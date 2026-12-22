"""Inferencia del mini-LLM en NumPy puro (sin PyTorch) para el plan gratuito de Render."""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[4]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.tokenizer import BOS, EOS, BPETokenizer  # noqa: E402

_EPS = 1e-5
_SQRT_2_OVER_PI = math.sqrt(2.0 / math.pi)


def _layernorm(x: np.ndarray, w: np.ndarray, b: np.ndarray) -> np.ndarray:
    mean = x.mean(axis=-1, keepdims=True)
    var = ((x - mean) ** 2).mean(axis=-1, keepdims=True)
    return (x - mean) / np.sqrt(var + _EPS) * w + b


def _gelu(x: np.ndarray) -> np.ndarray:
    return 0.5 * x * (1.0 + np.tanh(_SQRT_2_OVER_PI * (x + 0.044715 * x**3)))


def _softmax(x: np.ndarray) -> np.ndarray:
    x = x - np.max(x, axis=-1, keepdims=True)
    e = np.exp(x)
    return e / np.sum(e, axis=-1, keepdims=True)


class MiniLLM:
    """Decoder transformer con cache KV, cargado desde weights.npz (float16 -> float32)."""

    def __init__(self, artifacts_dir: Path):
        self.cfg = json.loads((artifacts_dir / "config.json").read_text(encoding="utf-8"))
        self.tokenizer = BPETokenizer.load(artifacts_dir / "tokenizer.json")
        raw = np.load(artifacts_dir / "weights.npz")
        self.w = {k: raw[k].astype(np.float32) for k in raw.files}
        self.n_layers = int(self.cfg["n_layers"])
        self.n_heads = int(self.cfg["n_heads"])
        self.head_dim = int(self.cfg["d_model"]) // self.n_heads
        self.scale = 1.0 / math.sqrt(self.head_dim)
        self.block_size = int(self.cfg["block_size"])

    def _step(self, token_id: int, pos: int, caches: list[list[np.ndarray]]) -> np.ndarray:
        w = self.w
        x = w["tok_emb.weight"][token_id] + w["pos_emb.weight"][pos]
        for i in range(self.n_layers):
            p = f"h{i}."
            h = _layernorm(x, w[p + "ln1.weight"], w[p + "ln1.bias"])
            c = h.shape[-1]
            qkv = h @ w[p + "qkv_w"].T + w[p + "qkv_b"]
            q, k, v = np.split(qkv, 3)
            q = q.reshape(self.n_heads, self.head_dim)
            k = k.reshape(self.n_heads, self.head_dim)
            v = v.reshape(self.n_heads, self.head_dim)

            k_cache, v_cache = caches[i]
            k_cache = np.concatenate([k_cache, k[None, :, :]], axis=0)
            v_cache = np.concatenate([v_cache, v[None, :, :]], axis=0)
            caches[i] = [k_cache, v_cache]

            scores = (q[:, None, :] @ k_cache.transpose(1, 2, 0)) * self.scale  # (H, 1, T)
            attn = _softmax(scores[:, -1, :])  # (H, T)
            out = (attn[:, None, :] @ v_cache.transpose(1, 0, 2)).reshape(c)
            x = x + (out @ w[p + "proj_w"].T + w[p + "proj_b"])

            h2 = _layernorm(x, w[p + "ln2.weight"], w[p + "ln2.bias"])
            ffn = _gelu(h2 @ w[p + "ff1_w"].T + w[p + "ff1_b"]) @ w[p + "ff2_w"].T + w[p + "ff2_b"]
            x = x + ffn

        x = _layernorm(x, w["ln_f.weight"], w["ln_f.bias"])
        return x @ w["tok_emb.weight"].T  # weight tying

    def generate(
        self,
        prompt: str,
        max_new_tokens: int = 80,
        temperature: float = 0.8,
        top_k: int = 40,
    ) -> str:
        ids = self.tokenizer.encode(prompt, bos=True)
        if not ids:
            ids = [self.tokenizer.vocab[BOS]]
        ids = ids[: self.block_size - 1]
        prompt_len = len(ids)
        empty = np.empty((0, self.n_heads, self.head_dim), dtype=np.float32)
        caches: list[list[np.ndarray]] = [[empty.copy(), empty.copy()] for _ in range(self.n_layers)]

        logits = None
        for pos, tid in enumerate(ids):
            logits = self._step(tid, pos, caches)
        pos = len(ids)

        for _ in range(max_new_tokens):
            if temperature <= 0.05:
                next_id = int(np.argmax(logits))
            else:
                scaled = logits / temperature
                if top_k > 0:
                    idx = np.argpartition(scaled, -min(top_k, len(scaled)))[-min(top_k, len(scaled)) :]
                    masked = np.full_like(scaled, -1e9)
                    masked[idx] = scaled[idx]
                    scaled = masked
                probs = _softmax(scaled)
                next_id = int(np.random.choice(len(probs), p=probs))
            if next_id == self.tokenizer.vocab[EOS]:
                break
            ids.append(next_id)
            if pos >= self.block_size - 1:
                break
            logits = self._step(next_id, pos, caches)
            pos += 1

        return self.tokenizer.decode(ids[prompt_len:])


def find_artifacts_dir() -> Path | None:
    candidates = []
    env = os.getenv("ML_ARTIFACTS_DIR")
    if env:
        candidates.append(Path(env))
    cwd = Path.cwd()
    candidates += [
        REPO_ROOT / "ml" / "artifacts",
        cwd / "ml" / "artifacts",
        cwd / "artifacts",
        REPO_ROOT / "ml" / "artifacts" / "default",
    ]
    for c in candidates:
        if (c / "weights.npz").is_file() and (c / "tokenizer.json").is_file() and (c / "config.json").is_file():
            return c
    return None


_MODEL: MiniLLM | None = None
_MODEL_DIR: Path | None = None


def get_model() -> MiniLLM | None:
    global _MODEL, _MODEL_DIR
    d = find_artifacts_dir()
    if d is None:
        return None
    if _MODEL is None or _MODEL_DIR != d:
        _MODEL = MiniLLM(d)
        _MODEL_DIR = d
    return _MODEL
