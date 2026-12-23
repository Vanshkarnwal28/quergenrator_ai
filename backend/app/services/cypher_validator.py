"""Cypher query validator and read-only safety guard."""
from __future__ import annotations

import re
from typing import Any, Dict, List, Tuple

DESTRUCTIVE_KEYWORDS = [
    r"\bDELETE\b",
    r"\bDETACH\s+DELETE\b",
    r"\bDROP\b",
    r"\bREMOVE\b",
    r"\bCREATE\s+(?:INDEX|CONSTRAINT|DATABASE|USER|ROLE|ALIAS)\b",
    r"\bALTER\s+(?:DATABASE|USER|ROLE|ALIAS)\b",
    r"\bTERMINATE\s+TRANSACTION\b",
    r"\bGRANT\b",
    r"\bREVOKE\b",
    r"\bDENY\b",
]

WRITE_KEYWORDS = [
    r"\bCREATE\b",
    r"\bMERGE\b",
    r"\bSET\b",
    r"\bFOREACH\b",
    r"\bLOAD\s+CSV\b",
]

SUSPICIOUS_PATTERNS = [
    (r"\bCALL\s+apoc\.(?:cypher\.run|periodic\.iterate|export|import|load)", "Potentially privileged APOC procedure call detected."),
    (r"\bCALL\s+dbms\.(?:security|cluster|shutdown)", "Administrative DBMS procedure calls are blocked."),
    (r";\s*\S+", "Multiple stacked Cypher statements are not allowed."),
]


def _strip_strings_and_comments(cypher: str) -> str:
    # Remove // line comments and /* */ block comments
    text = re.sub(r"//[^\n]*", " ", cypher)
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)
    # Mask single- and double-quoted string literals so keywords inside strings don't trigger false positives
    text = re.sub(r"'(?:\\.|[^'\\])*'", "''", text)
    text = re.sub(r'"(?:\\.|[^"\\])*"', '""', text)
    return text


def _check_balanced_delimiters(text: str) -> List[str]:
    pairs = {")": "(", "]": "[", "}": "{"}
    opens = set(pairs.values())
    stack: List[str] = []
    errors: List[str] = []
    for ch in text:
        if ch in opens:
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack[-1] != pairs[ch]:
                errors.append(f"Unbalanced delimiter '{ch}' in Cypher query.")
                return errors
            stack.pop()
    if stack:
        errors.append(f"Unclosed delimiter '{stack[-1]}' in Cypher query.")
    return errors


def validate_cypher(cypher: str, *, allow_writes: bool = False) -> Dict[str, Any]:
    raw = (cypher or "").strip()
    errors: List[str] = []
    warnings: List[str] = []
    is_destructive = False
    is_write = False
    has_leftover_placeholders = bool(re.search(r"_u(?:60|92|94|96|123|125|126)_", raw))

    if not raw:
        return {
            "valid": False,
            "is_read_only": True,
            "is_destructive": False,
            "blocked_reason": "Query is empty.",
            "errors": ["Query cannot be empty."],
            "warnings": [],
            "has_limit": False,
            "has_leftover_placeholders": False,
            "suggested_cypher": raw,
        }

    cleaned = _strip_strings_and_comments(raw)
    upper = cleaned.upper()

    # Check leftover tokenizer placeholders
    if has_leftover_placeholders:
        warnings.append(
            "Query still contains unresolved FLAN-T5 placeholder tokens (e.g. _u123_). Ensure reversible decoding ran."
        )

    # Check balanced delimiters
    errors.extend(_check_balanced_delimiters(cleaned))

    # Check basic starting clause
    if not re.search(r"\b(MATCH|OPTIONAL\s+MATCH|WITH|RETURN|CALL|UNWIND|SHOW|EXPLAIN|PROFILE|CREATE|MERGE)\b", upper):
        errors.append("Query must contain a valid Cypher clause (e.g. MATCH, RETURN, CALL, SHOW).")

    # Check suspicious / multi-statement patterns
    blocked_reason = None
    for pattern, msg in SUSPICIOUS_PATTERNS:
        if re.search(pattern, cleaned, flags=re.I):
            errors.append(msg)
            blocked_reason = blocked_reason or msg

    # Check destructive operations (ALWAYS blocked by default)
    for kw in DESTRUCTIVE_KEYWORDS:
        if re.search(kw, upper):
            is_destructive = True
            is_write = True
            msg = f"Destructive operation blocked by default ({kw.strip(chr(92)+'b')})."
            errors.append(msg)
            blocked_reason = blocked_reason or msg

    # Check write operations
    if not is_destructive:
        for kw in WRITE_KEYWORDS:
            if re.search(kw, upper):
                is_write = True
                if not allow_writes:
                    msg = "Write operations (CREATE, MERGE, SET, FOREACH) are blocked in read-only mode."
                    errors.append(msg)
                    blocked_reason = blocked_reason or msg
                else:
                    warnings.append("Query performs write operations. Review carefully before executing.")
                break

    has_limit = bool(re.search(r"\bLIMIT\s+(\d+|\$\w+)", upper))
    if not is_write and re.search(r"\bRETURN\b", upper) and not has_limit:
        warnings.append("No LIMIT clause detected; platform result limit will be applied safely.")

    return {
        "valid": len(errors) == 0,
        "is_read_only": not is_write,
        "is_destructive": is_destructive,
        "blocked_reason": blocked_reason,
        "errors": errors,
        "warnings": warnings,
        "has_limit": has_limit,
        "has_leftover_placeholders": has_leftover_placeholders,
        "sanitized_cypher": raw.rstrip(";").strip(),
    }


def apply_safe_limit(cypher: str, limit: int) -> Tuple[str, bool]:
    """Append LIMIT if read query with RETURN has no explicit LIMIT."""
    clean = (cypher or "").strip().rstrip(";").strip()
    stripped = _strip_strings_and_comments(clean).upper()
    if (
        re.search(r"\bRETURN\b", stripped)
        and not re.search(r"\bLIMIT\s+(\d+|\$\w+)", stripped)
        and not re.search(r"\b(CREATE|MERGE|SET|DELETE|REMOVE|DROP)\b", stripped)
        and not re.search(r"\b(COUNT|SUM|AVG|MIN|MAX|COLLECT)\s*\(", stripped)
    ):
        return f"{clean} LIMIT {int(limit)}", True
    return clean, False
