"""CSV & JSON multi-file upload, parsing, preview, and Neo4j/Sandbox import pipeline."""
from __future__ import annotations

import csv
import io
import json
import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Tuple

from app.core.config import get_settings


def _coerce_scalar(val: Any) -> Any:
    if val is None or isinstance(val, (int, float, bool)):
        return val
    s = str(val).strip()
    if s == "":
        return ""
    if s.lower() == "true":
        return True
    if s.lower() == "false":
        return False
    try:
        if s.isdigit() or (s.startswith("-") and s[1:].isdigit()):
            return int(s)
        return float(s)
    except ValueError:
        return s


def _parse_upload_bytes(filename: str, content: bytes) -> Tuple[str, List[str], List[Dict[str, Any]]]:
    ext = Path(filename).suffix.lower()
    text = content.decode("utf-8-sig", errors="replace")

    if ext == ".csv":
        reader = csv.DictReader(io.StringIO(text))
        columns = list(reader.fieldnames or [])
        rows = [{k: _coerce_scalar(v) for k, v in row.items() if k is not None} for row in reader]
        return "csv", columns, rows

    if ext == ".json":
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            # Support {"data": [...]} or {"records": [...]} or single object
            for candidate in ("data", "records", "rows", "items", "nodes"):
                if isinstance(parsed.get(candidate), list):
                    parsed = parsed[candidate]
                    break
            else:
                parsed = [parsed]
        if not isinstance(parsed, list):
            raise ValueError("JSON file must contain an array of objects.")
        rows: List[Dict[str, Any]] = []
        col_set: List[str] = []
        for item in parsed:
            if not isinstance(item, dict):
                continue
            flat = {str(k): _coerce_scalar(v) if not isinstance(v, (dict, list)) else json.dumps(v) for k, v in item.items()}
            for k in flat.keys():
                if k not in col_set:
                    col_set.append(k)
            rows.append(flat)
        return "json", col_set, rows

    if ext in (".dump", ".backup", ".tar", ".gz", ".zip"):
        raise ValueError(
            f"'{filename}' appears to be a Neo4j backup/archive file ({ext}). "
            "Do not upload binary database backups through the CSV/JSON mapper — use the "
            "Neo4j Backup Restoration Workflow tab for compatible `neo4j-admin database load` instructions."
        )

    raise ValueError(f"Unsupported file format '{ext}'. Upload .csv or .json files.")


def save_uploaded_file(company_id: str, filename: str, content: bytes) -> Dict[str, Any]:
    settings = get_settings()
    file_kind, columns, rows = _parse_upload_bytes(filename, content)
    file_id = str(uuid.uuid4())
    tenant_dir = Path(settings.UPLOAD_STORAGE_DIR) / company_id
    tenant_dir.mkdir(parents=True, exist_ok=True)
    target = tenant_dir / f"{file_id}.json"
    payload = {
        "file_id": file_id,
        "company_id": company_id,
        "filename": Path(filename).name,
        "file_type": file_kind,
        "columns": columns,
        "row_count": len(rows),
        "rows": rows,
    }
    target.write_text(json.dumps(payload), encoding="utf-8")
    return {
        "file_id": file_id,
        "filename": payload["filename"],
        "file_type": file_kind,
        "columns": columns,
        "row_count": len(rows),
        "preview_rows": rows[:8],
    }


def load_uploaded_file(company_id: str, file_id: str) -> Dict[str, Any]:
    settings = get_settings()
    safe_id = "".join(c for c in file_id if c.isalnum() or c == "-")
    path = Path(settings.UPLOAD_STORAGE_DIR) / company_id / f"{safe_id}.json"
    if not path.exists():
        raise FileNotFoundError(f"Uploaded file '{file_id}' not found in your workspace.")
    return json.loads(path.read_text(encoding="utf-8"))


def get_backup_restore_guide(database_name: str = "neo4j") -> Dict[str, Any]:
    return {
        "supported_formats": [".dump (Neo4j 5.x neo4j-admin database dump)", ".backup (Neo4j Enterprise online backup)"],
        "requirements": [
            "Matching Neo4j major/minor version between source backup and target instance.",
            "Self-hosted Neo4j requires stopping the target database before offline `database load`.",
            "Neo4j Aura users should upload `.dump` files via Neo4j Aura Console → Import → Upload dump file.",
            "GraphQuery AI never executes shell commands or unpacks raw binary backups inside the web API for tenant security.",
        ],
        "commands": [
            {
                "step": 1,
                "title": "Verify dump integrity",
                "command": f"neo4j-admin database dump {database_name} --to-path=/backups/",
            },
            {
                "step": 2,
                "title": "Stop target database (self-hosted)",
                "command": f"cypher-shell -d system \"STOP DATABASE {database_name};\"",
            },
            {
                "step": 3,
                "title": "Restore dump into Neo4j 5.x",
                "command": f"neo4j-admin database load {database_name} --from-path=/backups/ --overwrite-destination=true",
            },
            {
                "step": 4,
                "title": "Start database and reconnect in GraphQuery AI",
                "command": f"cypher-shell -d system \"START DATABASE {database_name};\"",
            },
        ],
    }
