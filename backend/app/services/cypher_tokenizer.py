"""Reversible Cypher tokenizer adaptation from FLAN-T5-Base Text2Cypher research.

Reference: flan_t5_base_text2cypher_lora-3.ipynb (Cell 7) & Research Paper Table II.
Seven printable ASCII characters missing from T5's SentencePiece vocabulary:
  <  (60)  -> _u60_
  \\  (92)  -> _u92_
  ^  (94)  -> _u94_
  `  (96)  -> _u96_
  {  (123) -> _u123_
  }  (125) -> _u125_
  ~  (126) -> _u126_
"""
from __future__ import annotations

import re
from typing import Any, Dict, List

MISSING_T5_CHARS: List[str] = ["<", "\\", "^", "`", "{", "}", "~"]

CHAR_METADATA: List[Dict[str, Any]] = [
    {"char": "<", "name": "Less-than sign", "ascii": 60, "placeholder": "_u60_", "usage": "Reverse arrows (<-[:REL]-) and comparisons (<, <=, <>)"},
    {"char": "\\", "name": "Backslash", "ascii": 92, "placeholder": "_u92_", "usage": "Escape sequences in string literals and regexes"},
    {"char": "^", "name": "Caret", "ascii": 94, "placeholder": "_u94_", "usage": "Power operator and regex start anchor"},
    {"char": "`", "name": "Backtick", "ascii": 96, "placeholder": "_u96_", "usage": "Escaping labels/properties with spaces or special chars"},
    {"char": "{", "name": "Left curly brace", "ascii": 123, "placeholder": "_u123_", "usage": "Property maps and map projections"},
    {"char": "}", "name": "Right curly brace", "ascii": 125, "placeholder": "_u125_", "usage": "Property maps and map projections"},
    {"char": "~", "name": "Tilde", "ascii": 126, "placeholder": "_u126_", "usage": "Regex match operator (=~)"},
]

ENC: Dict[str, str] = {c: f"_u{ord(c)}_" for c in MISSING_T5_CHARS}
_DEC_RE = re.compile(r"_u(\d+)_")


def norm(s: str) -> str:
    return " ".join((s or "").split())


def encode_cypher(s: str, placeholder_map: Dict[str, str] | None = None) -> str:
    mapping = placeholder_map or ENC
    return "".join(mapping.get(c, c) for c in (s or ""))


def decode_cypher(s: str, placeholder_map: Dict[str, str] | None = None) -> str:
    mapping = placeholder_map or ENC
    valid_chars = set(mapping.keys())

    def _sub(match: re.Match) -> str:
        code = int(match.group(1))
        ch = chr(code)
        return ch if ch in valid_chars else match.group(0)

    return _DEC_RE.sub(_sub, s or "")


def build_flan_t5_input(question: str, schema: str, placeholder_map: Dict[str, str] | None = None) -> str:
    """Exact prompt format from FLAN-T5-Base Text2Cypher notebook.

    Question is placed before Schema so it is never truncated.
    """
    q_enc = encode_cypher(norm(question), placeholder_map)
    s_enc = encode_cypher(norm(schema), placeholder_map)
    return f"Translate to Cypher. Question: {q_enc} Schema: {s_enc}"


def analyze_encoding(text: str) -> Dict[str, Any]:
    normalized = norm(text)
    encoded = encode_cypher(normalized)
    decoded = decode_cypher(encoded)
    replacements: List[Dict[str, Any]] = []
    for meta in CHAR_METADATA:
        count = normalized.count(meta["char"])
        if count > 0:
            replacements.append({**meta, "count": count})
    return {
        "original": text,
        "normalized": normalized,
        "encoded": encoded,
        "decoded": decoded,
        "round_trip_exact": norm(decoded) == normalized,
        "replacements": replacements,
        "total_replaced": sum(r["count"] for r in replacements),
    }
