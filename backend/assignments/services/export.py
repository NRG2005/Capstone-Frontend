"""Exports: Markdown (native), PDF (md→HTML→weasyprint), DOCX (pypandoc), ipynb.

PDF degrades gracefully: if weasyprint's system deps (Pango) are missing,
pdf_available() returns False and the frontend hides the button.
"""
import logging
import re
import tempfile
from pathlib import Path

from .mathtext import plain_math

log = logging.getLogger(__name__)

_CSS = """
body { font-family: 'Open Sans', 'DejaVu Sans', sans-serif; font-size: 11pt;
       color: #333; margin: 2cm; }
h1, h2, h3 { color: #055087; }
table { border-collapse: collapse; width: 100%; }
th { background: #055087; color: white; padding: 6px 10px; text-align: left; }
td { border: 1px solid #ddd; padding: 6px 10px; }
code { background: #f5f5f5; padding: 1px 4px; font-size: 10pt; }
pre { background: #f5f5f5; padding: 10px; overflow-x: auto; }
blockquote { border-left: 3px solid #0091CD; margin-left: 0; padding-left: 12px;
             color: #555; }
"""


_FIELD_LABELS = {"course": "Course", "difficulty": "Difficulty", "marks": "Marks",
                 "estimated_time": "Time", "ai_policy": "AI use"}


def unwrap_fence(md_text: str) -> str:
    """Drop the ```markdown fence the model sometimes puts around a whole document."""
    md = md_text.strip()
    opening = re.match(r"```(?:markdown|md)[ \t]*\n", md, re.IGNORECASE)
    if not opening:
        return md
    md = md[opening.end():].rstrip()
    if len(re.findall(r"^[ \t]*```", md, re.MULTILINE)) % 2:
        md = re.sub(r"\n```$", "", md)
    return md


def for_document(md_text: str) -> str:
    """For PDF/DOCX: the metadata header becomes one readable line. Left as it is, pandoc parses it as
    YAML (and fails on a colon inside the title) and the PDF prints it as stray text."""
    def info_line(match: re.Match) -> str:
        fields = []
        for line in match.group(1).splitlines():
            key, _, value = line.partition(":")
            if key in _FIELD_LABELS and value.strip():
                fields.append(f"**{_FIELD_LABELS[key]}:** {value.strip().strip(chr(34))}")
        return " · ".join(fields) + "\n\n"

    return re.sub(r"\A---[ \t]*\n(.*?)\n---[ \t]*\n", info_line, unwrap_fence(md_text), flags=re.DOTALL)


def md_to_html(md_text: str) -> str:
    import markdown

    body = markdown.markdown(md_text, extensions=["tables", "fenced_code"])
    return f"<html><head><meta charset='utf-8'><style>{_CSS}</style></head><body>{body}</body></html>"


def pdf_available() -> bool:
    try:
        import weasyprint  # noqa: F401
        return True
    except Exception:  # missing Pango etc. raises OSError at import time
        return False


def to_pdf(md_text: str) -> bytes:
    from weasyprint import HTML

    return HTML(string=md_to_html(plain_math(for_document(md_text)))).write_pdf()


def to_docx(md_text: str) -> bytes:
    import pypandoc

    with tempfile.NamedTemporaryFile(suffix=".docx", delete=False) as f:
        out_path = Path(f.name)
    try:
        pypandoc.convert_text(for_document(md_text), "docx", format="markdown-yaml_metadata_block", outputfile=str(out_path))
        return out_path.read_bytes()
    finally:
        out_path.unlink(missing_ok=True)
