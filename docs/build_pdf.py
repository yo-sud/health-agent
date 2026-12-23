"""Genera un PDF descargable con toda la documentacion del proyecto.

Uso:
    python docs/build_pdf.py

Requiere fpdf2 (`pip install fpdf2`) y las fuentes de Windows (`C:/Windows/Fonts`).
Salida: docs/Health-Agent-Documentacion.pdf
"""
from __future__ import annotations

import re
from pathlib import Path

from fpdf import FPDF

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(__file__).resolve().parent / "Health-Agent-Documentacion.pdf"

DOCS = [
    ("Descripción general", ROOT / "README.md"),
    ("Guía de uso (web)", ROOT / "docs" / "USO.md"),
    ("Arquitectura y modelo de datos", ROOT / "docs" / "ARQUITECTURA.md"),
    ("Referencia de la API", ROOT / "docs" / "API.md"),
    ("Despliegue: Neon + Render + Vercel", ROOT / "docs" / "DESPLIEGUE.md"),
    ("Mini-LLM desde cero y Gemini", ROOT / "docs" / "MINI_LLM_Y_GEMINI.md"),
    ("Guía rápida del módulo ml/", ROOT / "ml" / "README.md"),
]

FONT_DIR = Path("C:/Windows/Fonts")
FONTS = {
    "regular": str(FONT_DIR / "arial.ttf"),
    "bold": str(FONT_DIR / "arialbd.ttf"),
    "italic": str(FONT_DIR / "ariali.ttf"),
    "mono": str(FONT_DIR / "consola.ttf"),
}

REPLACEMENTS = {
    "→": "->",
    "←": "<-",
    "≤": "<=",
    "≥": ">=",
    "—": " - ",
    "–": "-",
    "“": '"',
    "”": '"',
    "‘": "'",
    "’": "'",
    "•": "-",
    "…": "...",
    "·": "*",
    "×": "x",
    "│": "|",
    "►": ">",
    "✓": "OK",
}


def safe(text: str) -> str:
    for k, v in REPLACEMENTS.items():
        text = text.replace(k, v)
    text = text.replace("\ufeff", "")
    # evitar caracteres de control que rompen el PDF
    return "".join(ch if ch >= " " or ch in "\n\t" else " " for ch in text)


def inline_segments(text: str) -> list[tuple[str, str]]:
    """Divide una linea en segmentos (estilo, texto) para negrita/code/enlaces."""
    pattern = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))")
    out: list[tuple[str, str]] = []
    pos = 0
    for m in pattern.finditer(text):
        if m.start() > pos:
            out.append(("regular", text[pos : m.start()]))
        token = m.group(0)
        if token.startswith("**") and token.endswith("**"):
            out.append(("bold", token[2:-2]))
        elif token.startswith("`") and token.endswith("`"):
            out.append(("mono", token[1:-1]))
        elif token.startswith("["):
            mm = re.match(r"\[([^\]]+)\]\(([^)]+)\)", token)
            assert mm
            label, url = mm.group(1), mm.group(2)
            if url.startswith("http"):
                out.append(("regular", f"{label} ({url})"))
            else:
                out.append(("regular", f"{label} ({url})"))
        pos = m.end()
    if pos < len(text):
        out.append(("regular", text[pos:]))
    return out


class DocPDF(FPDF):
    def __init__(self) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.set_auto_page_break(auto=True, margin=20)
        self.set_margins(18, 18, 18)
        self.add_font("Arial", "", FONTS["regular"])
        self.add_font("Arial", "B", FONTS["bold"])
        self.add_font("Arial", "I", FONTS["italic"])
        self.add_font("Mono", "", FONTS["mono"])
        self.current_doc = ""

    def header(self) -> None:
        if self.page_no() == 1:
            return
        self.set_font("Arial", "", 8)
        self.set_text_color(110, 110, 110)
        self.cell(0, 6, "Health Agent - Documentación del proyecto", align="L")
        self.cell(0, 6, self.current_doc, align="R", new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(210, 210, 210)
        self.line(18, 15, 192, 15)
        self.ln(5)
        self.set_text_color(20, 20, 20)

    def footer(self) -> None:
        if self.page_no() == 1:
            return
        self.set_y(-14)
        self.set_font("Arial", "", 8)
        self.set_text_color(110, 110, 110)
        self.cell(0, 6, "Información orientativa - No diagnostica ni receta", align="L")
        self.cell(0, 6, f"Pagina {self.page_no()}", align="R")
        self.set_text_color(20, 20, 20)

    def write_inline(self, text: str, size: float = 9.5, style: str = "regular") -> None:
        text = safe(text).replace("```", "")
        for seg_style, seg_text in inline_segments(text):
            seg_text = seg_text.replace("`", "")
            if "](" in seg_text:
                seg_text = seg_text.replace("](", " (")
                if seg_text.endswith(")"):
                    seg_text = seg_text[:-1]
            if seg_style == "mono":
                self.set_font("Mono", "", size - 0.5)
            else:
                self.set_font("Arial", "B" if seg_style == "bold" else "", size)
            self.write(5, seg_text)
        self.set_font("Arial", "B" if style == "bold" else "", size)
        self.ln(5)

    def heading(self, text: str, level: int) -> None:
        text = safe(re.sub(r"[`*]", "", text))
        self.ln(2 if level > 1 else 4)
        sizes = {1: 16, 2: 13, 3: 11, 4: 10}
        self.set_font("Arial", "B", sizes.get(level, 10))
        self.set_text_color(20, 60, 110) if level <= 2 else self.set_text_color(30, 30, 30)
        self.multi_cell(0, sizes.get(level, 10) * 0.55, text, new_x="LMARGIN", new_y="NEXT")
        self.set_text_color(20, 20, 20)
        self.ln(1.5)

    def code_block(self, lines: list[str]) -> None:
        self.ln(1)
        self.set_fill_color(245, 246, 248)
        self.set_draw_color(225, 228, 232)
        for line in lines:
            line = safe(line) or " "
            # dividir lineas muy largas para que no se salgan del margen
            width = self.epw - 6
            chunks = []
            current = ""
            for word in line.split(" "):
                candidate = f"{current} {word}".strip()
                if self.get_string_width(candidate) > width and current:
                    chunks.append(current)
                    current = word
                else:
                    current = candidate
            chunks.append(current)
            for ch in chunks:
                self.set_font("Mono", "", 7.8)
                self.cell(3, 4.6, "", fill=True)
                self.cell(self.epw - 3, 4.6, ch, fill=True, new_x="LMARGIN", new_y="NEXT")
        self.ln(2)

    def quote(self, text: str) -> None:
        text = safe(re.sub(r"^>\s*", "", text))
        text = re.sub(r"[`*]", "", text)
        text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1 (\2)", text)
        text = text.replace("](", " (")
        self.ln(1)
        self.set_fill_color(235, 242, 250)
        self.set_draw_color(60, 110, 175)
        y0 = self.get_y()
        self.set_x(22)
        self.set_font("Arial", "I", 9.3)
        self.multi_cell(self.epw - 4, 5.2, text, fill=True, new_x="LMARGIN", new_y="NEXT")
        y1 = self.get_y()
        self.rect(18, y0, 1.6, y1 - y0, style="F")
        self.set_font("Arial", "", 9.5)
        self.ln(1.5)

    def bullet(self, text: str, indent: int = 0) -> None:
        text = safe(text)
        self.set_x(18 + indent * 5)
        self.set_font("Arial", "", 9.5)
        marker = "-  " if indent == 0 else "*  "
        self.cell(7, 5, marker)
        self.write_inline(text, size=9.5)

    def table(self, rows: list[list[str]]) -> None:
        if not rows:
            return
        cols = len(rows[0])
        widths = [self.epw / cols] * cols
        # ajustar ancho segun contenido
        for row in rows:
            for i, cell in enumerate(row[:cols]):
                w = self.get_string_width(safe(re.sub(r"[*`\[\]]", "", cell))) + 6
                widths[i] = max(widths[i], min(w, self.epw * 0.55))
        scale = self.epw / sum(widths)
        widths = [w * scale for w in widths]

        self.ln(1)
        for r_idx, row in enumerate(rows):
            cells = [safe(re.sub(r"[*`\[\]]", "", c)).strip() for c in row[:cols]]
            lines_per_cell = []
            for i, text in enumerate(cells):
                words = text.split(" ")
                wrapped, cur = [], ""
                for w in words:
                    cand = f"{cur} {w}".strip()
                    if self.get_string_width(cand) > widths[i] - 4 and cur:
                        wrapped.append(cur)
                        cur = w
                    else:
                        cur = cand
                wrapped.append(cur)
                lines_per_cell.append(wrapped)
            height = max(len(l) for l in lines_per_cell) * 4.6 + 2.4
            if self.get_y() + height > self.page_break_trigger:
                self.add_page()
            self.set_fill_color(230, 238, 248) if r_idx == 0 else self.set_fill_color(255, 255, 255)
            self.set_draw_color(210, 215, 222)
            x0 = self.get_x()
            y0 = self.get_y()
            for i, wrapped in enumerate(lines_per_cell):
                self.set_font("Arial", "B" if r_idx == 0 else "", 8.3)
                x = x0 + sum(widths[:i])
                self.rect(x, y0, widths[i], height, style="DF")
                self.set_xy(x + 2, y0 + 1.2)
                for line in wrapped:
                    self.cell(widths[i] - 4, 4.6, line, new_x="LMARGIN", new_y="NEXT")
                    self.set_x(x + 2)
            self.set_xy(x0, y0 + height)
        self.ln(2)


def render_markdown(pdf: DocPDF, text: str) -> None:
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        if stripped.startswith("```"):
            i += 1
            block = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                block.append(lines[i])
                i += 1
            i += 1
            pdf.code_block(block)
            continue

        if stripped.startswith(">"):
            quote_lines = [stripped.lstrip(">").strip()]
            i += 1
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote_lines.append(lines[i].strip().lstrip(">").strip())
                i += 1
            pdf.quote(" ".join(quote_lines))
            continue

        if stripped.startswith("|") and stripped.endswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:\-|]+\|$", lines[i + 1].strip()):
            rows = []
            header = [c.strip() for c in stripped.strip("|").split("|")]
            rows.append(header)
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            pdf.table(rows)
            continue

        m = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if m:
            pdf.heading(m.group(2), len(m.group(1)))
            i += 1
            continue

        if re.match(r"^([-*+]|\d+\.)\s+", stripped):
            bullet_match = re.match(r"^( *)([-*+]|\d+\.)\s+(.+)$", line)
            assert bullet_match
            indent = len(bullet_match.group(1)) // 2
            content = bullet_match.group(3)
            # continuar lineas indentadas del mismo item
            i += 1
            while (
                i < len(lines)
                and lines[i].startswith("  ")
                and lines[i].strip()
                and not lines[i].strip().startswith("```")
                and not re.match(r"^\s*([-*+]|\d+\.)\s+", lines[i])
            ):
                content += " " + lines[i].strip()
                i += 1
            pdf.bullet(content, indent=indent)
            if i < len(lines) and lines[i].strip().startswith("```"):
                i += 1
                block = []
                while i < len(lines) and not lines[i].strip().startswith("```"):
                    block.append(lines[i].strip())
                    i += 1
                i += 1
                pdf.code_block(block)
            continue

        pdf.write_inline(stripped)
        i += 1


def main() -> None:
    pdf = DocPDF()
    pdf.set_title("Health Agent - Documentación del proyecto")
    pdf.set_author("Health Agent")
    pdf.set_subject("Arquitectura, uso, API, despliegue y mini-LLM desde cero")

    # Portada
    pdf.add_page()
    pdf.ln(30)
    pdf.set_font("Arial", "B", 28)
    pdf.set_text_color(20, 60, 110)
    pdf.multi_cell(0, 13, "Health Agent", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Arial", "B", 15)
    pdf.set_text_color(40, 40, 40)
    pdf.multi_cell(0, 9, "Documentación del proyecto", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(8)
    pdf.set_font("Arial", "", 11)
    pdf.set_text_color(80, 80, 80)
    pdf.multi_cell(
        0,
        6.5,
        "Asistente de apoyo en salud (no diagnóstico) con check-ins, tendencias, resumen para consulta, "
        "guardrails y mini-LLM entrenado desde cero.\n\n"
        "Stack: Next.js (Vercel) + FastAPI (Render) + Postgres (Neon) + mini-LLM en NumPy.\n"
        "Dataset opcional con Gemini solo para entrenamiento.\n\n"
        "URLs: https://health-agent-beryl.vercel.app/  |  https://health-agent-api.onrender.com",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(12)
    pdf.set_text_color(20, 20, 20)
    pdf.heading("Contenido", 2)
    for idx, (title, _) in enumerate(DOCS, 1):
        pdf.bullet(f"{idx}. {title}")
    pdf.ln(10)
    pdf.set_font("Arial", "I", 9)
    pdf.set_text_color(110, 110, 110)
    pdf.multi_cell(
        0,
        5,
        "Información orientativa, no constituye diagnóstico ni reemplaza evaluación médica. "
        "Usar únicamente datos de demostración.",
        new_x="LMARGIN",
        new_y="NEXT",
    )

    for title, path in DOCS:
        pdf.current_doc = title
        pdf.add_page()
        pdf.heading(title, 1)
        render_markdown(pdf, path.read_text(encoding="utf-8-sig"))

    pdf.output(str(OUT))
    print(f"PDF generado: {OUT} ({OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
