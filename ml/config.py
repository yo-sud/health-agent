"""Configuracion compartida entre entrenamiento (PyTorch/Colab) e inferencia (NumPy/Render)."""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"


@dataclass
class MiniGPTConfig:
    vocab_size: int = 2048
    block_size: int = 128
    d_model: int = 192
    n_heads: int = 4
    n_layers: int = 4
    d_ff: int = 768
    dropout: float = 0.1

    @property
    def head_dim(self) -> int:
        return self.d_model // self.n_heads

    def save(self, path: Path | str) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(json.dumps(asdict(self), indent=2), encoding="utf-8")

    @classmethod
    def load(cls, path: Path | str) -> "MiniGPTConfig":
        return cls(**json.loads(Path(path).read_text(encoding="utf-8")))
