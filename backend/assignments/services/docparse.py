"""Parse uploaded documents (PDF / PPTX / DOCX / TXT / MD) into plain text."""
from pathlib import Path

SUPPORTED_EXTS = {".pdf", ".pptx", ".docx", ".txt", ".md"}


class ParseError(Exception):
    pass


def parse_document(path: Path) -> tuple[str, int]:
    """Return (text, n_pages_or_slides)."""
    ext = path.suffix.lower()
    if ext == ".pdf":
        return _parse_pdf(path)
    if ext == ".pptx":
        return _parse_pptx(path)
    if ext == ".docx":
        return _parse_docx(path)
    if ext in {".txt", ".md"}:
        text = path.read_text(errors="replace")
        return text, max(1, text.count("\n") // 45)
    raise ParseError(f"Unsupported file type: {ext}")


def _parse_pdf(path: Path) -> tuple[str, int]:
    import fitz  # pymupdf

    doc = fitz.open(path)
    try:
        pages = [page.get_text() for page in doc]
        return "\n\n".join(pages), len(pages)
    finally:
        doc.close()


def _parse_pptx(path: Path) -> tuple[str, int]:
    from pptx import Presentation

    prs = Presentation(str(path))
    slides_text = []
    for i, slide in enumerate(prs.slides, 1):
        texts = [
            shape.text_frame.text
            for shape in slide.shapes
            if shape.has_text_frame and shape.text_frame.text.strip()
        ]
        if texts:
            slides_text.append(f"[Slide {i}]\n" + "\n".join(texts))
    return "\n\n".join(slides_text), len(prs.slides)


def _parse_docx(path: Path) -> tuple[str, int]:
    import docx

    d = docx.Document(str(path))
    paras = [p.text for p in d.paragraphs if p.text.strip()]
    text = "\n".join(paras)
    return text, max(1, len(paras) // 25)
