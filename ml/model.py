"""Mini-GPT (decoder transformer) escrito desde cero en PyTorch, sin modelos preentrenados."""
from __future__ import annotations

import math
from dataclasses import dataclass

import torch
import torch.nn as nn
import torch.nn.functional as F

from config import MiniGPTConfig


class LayerNorm(nn.Module):
    """LayerNorm manual (media/varianza sobre la ultima dimension)."""

    def __init__(self, dim: int, eps: float = 1e-5):
        super().__init__()
        self.weight = nn.Parameter(torch.ones(dim))
        self.bias = nn.Parameter(torch.zeros(dim))
        self.eps = eps

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        mean = x.mean(dim=-1, keepdim=True)
        var = x.var(dim=-1, keepdim=True, unbiased=False)
        return (x - mean) / torch.sqrt(var + self.eps) * self.weight + self.bias


class CausalSelfAttention(nn.Module):
    def __init__(self, cfg: MiniGPTConfig):
        super().__init__()
        assert cfg.d_model % cfg.n_heads == 0
        self.n_heads = cfg.n_heads
        self.head_dim = cfg.head_dim
        self.scale = 1.0 / math.sqrt(self.head_dim)
        c = cfg.d_model
        self.qkv_w = nn.Parameter(torch.empty(3 * c, c))
        self.qkv_b = nn.Parameter(torch.zeros(3 * c))
        self.proj_w = nn.Parameter(torch.empty(c, c))
        self.proj_b = nn.Parameter(torch.zeros(c))
        self.drop = nn.Dropout(cfg.dropout)
        nn.init.normal_(self.qkv_w, std=0.02)
        nn.init.normal_(self.proj_w, std=0.02 / math.sqrt(2 * cfg.n_layers))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        b, t, c = x.shape
        qkv = F.linear(x, self.qkv_w, self.qkv_b).view(b, t, 3, self.n_heads, self.head_dim)
        q, k, v = qkv.unbind(dim=2)  # (B,T,H,D)
        q = q.transpose(1, 2)  # (B,H,T,D)
        k = k.transpose(1, 2)
        v = v.transpose(1, 2)
        scores = (q @ k.transpose(-2, -1)) * self.scale
        mask = torch.tril(torch.ones(t, t, dtype=torch.bool, device=x.device)).view(1, 1, t, t)
        scores = scores.masked_fill(~mask, float("-inf"))
        attn = F.softmax(scores, dim=-1)
        attn = self.drop(attn)
        out = (attn @ v).transpose(1, 2).contiguous().view(b, t, c)
        return self.drop(F.linear(out, self.proj_w, self.proj_b))


class MLP(nn.Module):
    def __init__(self, cfg: MiniGPTConfig):
        super().__init__()
        c, ff = cfg.d_model, cfg.d_ff
        self.ff1_w = nn.Parameter(torch.empty(ff, c))
        self.ff1_b = nn.Parameter(torch.zeros(ff))
        self.ff2_w = nn.Parameter(torch.empty(c, ff))
        self.ff2_b = nn.Parameter(torch.zeros(c))
        self.drop = nn.Dropout(cfg.dropout)
        nn.init.normal_(self.ff1_w, std=0.02)
        nn.init.normal_(self.ff2_w, std=0.02 / math.sqrt(2 * cfg.n_layers))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = F.gelu(F.linear(x, self.ff1_w, self.ff1_b))
        return self.drop(F.linear(h, self.ff2_w, self.ff2_b))


class Block(nn.Module):
    def __init__(self, cfg: MiniGPTConfig):
        super().__init__()
        self.ln1 = LayerNorm(cfg.d_model)
        self.attn = CausalSelfAttention(cfg)
        self.ln2 = LayerNorm(cfg.d_model)
        self.mlp = MLP(cfg)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = x + self.attn(self.ln1(x))
        x = x + self.mlp(self.ln2(x))
        return x


class MiniGPT(nn.Module):
    """Decoder-only transformer con pesos atados (lm_head = embedding de tokens)."""

    def __init__(self, cfg: MiniGPTConfig):
        super().__init__()
        self.cfg = cfg
        self.tok_emb = nn.Embedding(cfg.vocab_size, cfg.d_model)
        self.pos_emb = nn.Embedding(cfg.block_size, cfg.d_model)
        self.drop = nn.Dropout(cfg.dropout)
        self.blocks = nn.ModuleList([Block(cfg) for _ in range(cfg.n_layers)])
        self.ln_f = LayerNorm(cfg.d_model)
        self.lm_head = nn.Linear(cfg.d_model, cfg.vocab_size, bias=False)
        self.lm_head.weight = self.tok_emb.weight  # weight tying
        self.apply(self._init_weights)

    @staticmethod
    def _init_weights(module: nn.Module) -> None:
        if isinstance(module, nn.Embedding):
            nn.init.normal_(module.weight, std=0.02)

    def forward(self, idx: torch.Tensor, targets: torch.Tensor | None = None):
        _, t = idx.shape
        assert t <= self.cfg.block_size, "secuencia mas larga que block_size"
        pos = torch.arange(t, device=idx.device)
        x = self.drop(self.tok_emb(idx) + self.pos_emb(pos))
        for block in self.blocks:
            x = block(x)
        logits = self.lm_head(self.ln_f(x))
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1))
        return logits, loss

    @torch.no_grad()
    def generate(
        self, idx: torch.Tensor, max_new_tokens: int, temperature: float = 0.8, top_k: int = 40
    ) -> torch.Tensor:
        self.eval()
        for _ in range(max_new_tokens):
            idx_cond = idx[:, -self.cfg.block_size :]
            logits, _ = self(idx_cond)
            logits = logits[:, -1, :] / max(temperature, 1e-4)
            if top_k > 0:
                v, _ = torch.topk(logits, min(top_k, logits.size(-1)))
                logits[logits < v[:, [-1]]] = float("-inf")
            probs = F.softmax(logits, dim=-1)
            next_id = torch.multinomial(probs, num_samples=1)
            idx = torch.cat((idx, next_id), dim=1)
        return idx

    def export_npz(self, path: str) -> None:
        """Exporta pesos en float16 para inferencia ligera con NumPy (sin PyTorch en Render)."""
        sd = self.state_dict()
        arrays = {
            "tok_emb.weight": sd["tok_emb.weight"],
            "pos_emb.weight": sd["pos_emb.weight"],
            "ln_f.weight": sd["ln_f.weight"],
            "ln_f.bias": sd["ln_f.bias"],
        }
        for i in range(self.cfg.n_layers):
            b = f"blocks.{i}"
            arrays[f"h{i}.ln1.weight"] = sd[f"{b}.ln1.weight"]
            arrays[f"h{i}.ln1.bias"] = sd[f"{b}.ln1.bias"]
            arrays[f"h{i}.qkv_w"] = sd[f"{b}.attn.qkv_w"]
            arrays[f"h{i}.qkv_b"] = sd[f"{b}.attn.qkv_b"]
            arrays[f"h{i}.proj_w"] = sd[f"{b}.attn.proj_w"]
            arrays[f"h{i}.proj_b"] = sd[f"{b}.attn.proj_b"]
            arrays[f"h{i}.ln2.weight"] = sd[f"{b}.ln2.weight"]
            arrays[f"h{i}.ln2.bias"] = sd[f"{b}.ln2.bias"]
            arrays[f"h{i}.ff1_w"] = sd[f"{b}.mlp.ff1_w"]
            arrays[f"h{i}.ff1_b"] = sd[f"{b}.mlp.ff1_b"]
            arrays[f"h{i}.ff2_w"] = sd[f"{b}.mlp.ff2_w"]
            arrays[f"h{i}.ff2_b"] = sd[f"{b}.mlp.ff2_b"]
        import numpy as np

        np.savez_compressed(path, **{k: v.detach().cpu().numpy().astype(np.float16) for k, v in arrays.items()})
