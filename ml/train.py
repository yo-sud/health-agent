"""Entrena el mini-LLM desde cero. Disenado para ejecutarse en Google Colab (GPU) o local."""
from __future__ import annotations

import argparse
import json
import math
import time
from pathlib import Path

import torch

from config import ARTIFACTS_DIR, MiniGPTConfig
from corpus import generate_corpus, load_extra_corpus
from model import MiniGPT
from tokenizer import BOS, EOS, BPETokenizer

SAFE_PROMPT = "Pregunta: ?Como puedo organizar mis sintomas antes de la consulta?\nRespuesta:"


def get_batch(data: torch.Tensor, block_size: int, batch_size: int, device: str):
    ix = torch.randint(0, len(data) - block_size - 1, (batch_size,))
    x = torch.stack([data[i : i + block_size] for i in ix])
    y = torch.stack([data[i + 1 : i + block_size + 1] for i in ix])
    return x.to(device), y.to(device)


@torch.no_grad()
def estimate_loss(model: MiniGPT, data: torch.Tensor, cfg: MiniGPTConfig, device: str, iters: int = 20):
    model.eval()
    losses = []
    for _ in range(iters):
        x, y = get_batch(data, cfg.block_size, 16, device)
        _, loss = model(x, y)
        losses.append(loss.item())
    model.train()
    mean = sum(losses) / len(losses)
    return mean, math.exp(min(mean, 20))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus-blocks", type=int, default=8000)
    ap.add_argument("--extra-corpus", type=str, default="")
    ap.add_argument("--vocab-size", type=int, default=2048)
    ap.add_argument("--block-size", type=int, default=128)
    ap.add_argument("--d-model", type=int, default=256)
    ap.add_argument("--n-heads", type=int, default=4)
    ap.add_argument("--n-layers", type=int, default=4)
    ap.add_argument("--d-ff", type=int, default=1024)
    ap.add_argument("--dropout", type=float, default=0.1)
    ap.add_argument("--max-steps", type=int, default=4000)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out-dir", type=str, default=str(ARTIFACTS_DIR))
    ap.add_argument("--sample-prompt", type=str, default=SAFE_PROMPT)
    ap.add_argument("--device", type=str, default="cuda" if torch.cuda.is_available() else "cpu")
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    device = args.device
    print(f"Dispositivo: {device} | torch {torch.__version__}", flush=True)

    # 1) Corpus sintetico (+ textos propios opcionales)
    text = generate_corpus(seed=args.seed, blocks=args.corpus_blocks)
    if args.extra_corpus:
        extra_path = Path(args.extra_corpus)
        if extra_path.is_file() and extra_path.suffix == ".jsonl":
            import json as _json
            rows = [_json.loads(l) for l in extra_path.read_text(encoding="utf-8").splitlines() if l.strip()]
            extra = "\n\n".join(f"Pregunta: {r['pregunta']}\nRespuesta: {r['respuesta']}" for r in rows if r.get('pregunta') and r.get('respuesta'))
        else:
            extra = load_extra_corpus(extra_path)
        text += "\n\n" + extra
        print(f"Corpus extra: {len(extra):,} caracteres", flush=True)
    print(f"Corpus: {len(text):,} caracteres", flush=True)
    (out_dir / "corpus_preview.txt").write_text(text[:4000], encoding="utf-8")

    # 2) Tokenizador BPE entrenado desde cero
    tokenizer = BPETokenizer.train(text, vocab_size=args.vocab_size)
    tokenizer.save(out_dir / "tokenizer.json")
    ids = tokenizer.encode(text)
    data = torch.tensor(ids, dtype=torch.long)
    print(f"Vocabulario: {tokenizer.vocab_size} tokens | Secuencia: {len(ids):,} tokens", flush=True)
    assert len(data) > args.block_size + 2, "corpus demasiado corto"

    # 3) Modelo desde cero
    cfg = MiniGPTConfig(
        vocab_size=tokenizer.vocab_size,
        block_size=args.block_size,
        d_model=args.d_model,
        n_heads=args.n_heads,
        n_layers=args.n_layers,
        d_ff=args.d_ff,
        dropout=args.dropout,
    )
    cfg.save(out_dir / "config.json")
    model = MiniGPT(cfg).to(device)
    params = sum(p.numel() for p in model.parameters())
    print(f"Parametros: {params:,}", flush=True)

    # 4) Entrenamiento: AdamW + warmup + cosine decay
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    warmup = max(20, args.max_steps // 20)

    def lr_at(step: int) -> float:
        if step < warmup:
            return args.lr * (step + 1) / warmup
        progress = (step - warmup) / max(1, args.max_steps - warmup)
        return args.lr * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * progress)))

    t0 = time.time()
    model.train()
    for step in range(args.max_steps):
        for pg in optimizer.param_groups:
            pg["lr"] = lr_at(step)
        x, y = get_batch(data, cfg.block_size, args.batch_size, device)
        _, loss = model(x, y)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()

        if (step + 1) % 250 == 0 or step == 0:
            val_loss, ppl = estimate_loss(model, data, cfg, device)
            elapsed = time.time() - t0
            print(
                f"paso {step + 1}/{args.max_steps} | train {loss.item():.4f} | "
                f"val {val_loss:.4f} | perplejidad {ppl:.2f} | {elapsed:.1f}s",
                flush=True,
            )

    # 5) Muestra de generacion
    prompts = [
        SAFE_PROMPT,
        "Pregunta: ?Que debo anotar en un check-in?\nRespuesta:",
        "Pregunta: ?Como preparo un resumen para mi cita medica?\nRespuesta:",
    ]
    samples = []
    for p in prompts:
        prompt_ids = tokenizer.encode(p, bos=True)
        prompt_ids = prompt_ids[: cfg.block_size - 1]
        gen = model.generate(torch.tensor([prompt_ids], device=device), 120, temperature=0.7, top_k=30)[0].tolist()
        samples.append(tokenizer.decode(gen))
    sample = "\n\n".join(samples)
    print("\n--- MUESTRA GENERADA ---\n" + sample + "\n-------------------------\n", flush=True)
    (out_dir / "sample.txt").write_text(sample, encoding="utf-8")

    # 6) Exportar artefactos para Render (solo NumPy, sin PyTorch)
    model.export_npz(str(out_dir / "weights.npz"))
    (out_dir / "metadata.json").write_text(
        json.dumps(
            {
                "parameters": params,
                "corpus_chars": len(text),
                "tokens": len(ids),
                "steps": args.max_steps,
                "device": device,
                "vocab_size": tokenizer.vocab_size,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Artefactos listos en {out_dir}: config.json, tokenizer.json, weights.npz", flush=True)


if __name__ == "__main__":
    main()
