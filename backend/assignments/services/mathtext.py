r"""Turns the simple LaTeX in generated assignments ($K=5$, $D_{\text{forget}}$) into readable Unicode text.

Used for PDF downloads only (pandoc renders maths natively in DOCX). Mirrors
frontend/src/modules/assignment-generator/math.ts, which does the same for the preview.
"""
import re

_SYMBOLS = {
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε", "eta": "η",
    "theta": "θ", "lambda": "λ", "mu": "μ", "pi": "π", "sigma": "σ", "tau": "τ", "phi": "φ", "Delta": "Δ",
    "Theta": "Θ", "Sigma": "Σ", "cdot": "·", "times": "×", "neq": "≠", "leq": "≤", "le": "≤", "geq": "≥",
    "ge": "≥", "approx": "≈", "sim": "∼", "pm": "±", "in": "∈", "notin": "∉", "subset": "⊂",
    "subseteq": "⊆", "cup": "∪", "cap": "∩", "setminus": "∖", "mid": "|", "to": "→", "rightarrow": "→",
    "leftarrow": "←", "infty": "∞", "sum": "Σ", "prod": "Π", "nabla": "∇", "partial": "∂", "forall": "∀",
    "ll": "≪", "gg": "≫", "dots": "…", "ldots": "…", "cdots": "⋯", "left": "", "right": "", "quad": " ",
}
_SUPER = dict(zip("0123456789+-nT", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿᵀ"))
_SUB = dict(zip("0123456789+-ijknt", "₀₁₂₃₄₅₆₇₈₉₊₋ᵢⱼₖₙₜ"))


def _group(s: str) -> str:
    return s if re.fullmatch(r"[\w.]+|.", s) else f"({s})"


def _script(body: str, table: dict, marker: str) -> str:
    return "".join(table[c] for c in body) if all(c in table for c in body) else marker + _group(body)


_NESTED = [
    (r"\\(?:text|textbf|textit|mathrm|mathbf|mathit|mathcal|operatorname)\s*\{([^{}]*)\}", lambda m: m[1]),
    (r"\\mathbb\s*\{R\}", lambda m: "ℝ"),
    (r"\\hat\s*\{([^{}]*)\}", lambda m: m[1] + "\u0302"),
    (r"\\bar\s*\{([^{}]*)\}", lambda m: m[1] + "\u0304"),
    (r"\\sqrt\s*\{([^{}]*)\}", lambda m: "√" + _group(m[1])),
    (r"\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", lambda m: f"{_group(m[1])}/{_group(m[2])}"),
    (r"\^\{([^{}]*)\}", lambda m: _script(m[1], _SUPER, "^")),
    (r"_\{([^{}]*)\}", lambda m: _script(m[1], _SUB, "_")),
]


def _convert(tex: str) -> str:
    s = tex.replace("\\{", "\x01").replace("\\}", "\x02")
    previous = None
    while s != previous:
        previous = s
        for pattern, repl in _NESTED:
            s = re.sub(pattern, repl, s)
    s = re.sub(r"\\([a-zA-Z]+)", lambda m: _SYMBOLS.get(m[1], m[1]), s)
    s = re.sub(r"\^([0-9nT])", lambda m: _SUPER[m[1]], s)
    s = re.sub(r"_([0-9ijknt])(?![a-zA-Z])", lambda m: _SUB[m[1]], s)
    s = re.sub(r"\\[,;:! ]", " ", s)
    s = re.sub(r"\\([%$#&_])", r"\1", s)
    s = re.sub(r"[{}]", "", s)
    return s.replace("\x01", "{").replace("\x02", "}").replace("*", "∗").strip()


def plain_math(markdown: str) -> str:
    # Odd-numbered pieces are code blocks or inline code: leave their dollar signs alone.
    parts = re.split(r"(```[\s\S]*?(?:```|\Z)|`[^`\n]*`)", markdown)
    for i in range(0, len(parts), 2):
        s = re.sub(r"\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]", lambda m: f"\n\n{_convert(m[1] or m[2])}\n\n", parts[i])
        s = re.sub(r"\\\(([\s\S]+?)\\\)", lambda m: _convert(m[1]), s)
        # Same rule as pandoc, so prices such as "$5 and $10" are not treated as maths.
        parts[i] = re.sub(r"\$(?!\s)([^$\n]*?[^$\s\\])\$(?!\d)", lambda m: _convert(m[1]), s)
    return "".join(parts)
