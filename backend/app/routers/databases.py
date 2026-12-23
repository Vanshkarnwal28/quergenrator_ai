from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import decrypt_secret, encrypt_secret
from app.models.entities import DatabaseConnection, ImportJob, User, UserRole
from app.schemas.api_schemas import (
    ConnectDatabaseRequest,
    CreateSandboxRequest,
    DatabaseOut,
    ImportRequest,
    TestConnectionRequest,
)
from app.services.audit_service import log_audit
from app.services.import_service import (
    get_backup_restore_guide,
    load_uploaded_file,
    save_uploaded_file,
)
from app.services.neo4j_service import (
    batch_import_to_neo4j,
    detect_connection_type,
    fetch_neo4j_schema,
    test_neo4j_connection,
)
from app.services.sandbox_graph import (
    batch_import_to_sandbox,
    get_sandbox_schema,
    seed_sandbox,
)

router = APIRouter(prefix="/databases", tags=["Databases"])


def _get_tenant_db(db: Session, company_id: str, db_id: str) -> DatabaseConnection:
    conn = (
        db.query(DatabaseConnection)
        .filter(DatabaseConnection.id == db_id, DatabaseConnection.company_id == company_id)
        .first()
    )
    if not conn:
        raise HTTPException(status_code=404, detail="Database connection not found in your workspace.")
    return conn


def _sync_schema(db: Session, conn: DatabaseConnection) -> Dict[str, Any]:
    if conn.connection_type == "sandbox":
        schema = get_sandbox_schema(db, conn)
    else:
        pw = decrypt_secret(conn.encrypted_password)
        schema = fetch_neo4j_schema(conn.uri, conn.username, pw, conn.database_name)
    conn.schema_cache_json = json.dumps(schema)
    conn.node_count = schema.get("node_count", 0)
    conn.relationship_count = schema.get("relationship_count", 0)
    conn.schema_status = "synced"
    conn.last_schema_sync_at = datetime.now(timezone.utc)
    conn.status = "connected"
    db.commit()
    db.refresh(conn)
    return schema


@router.post("/test-connection")
def test_connection(
    payload: TestConnectionRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA, UserRole.DEVELOPER])),
):
    if payload.uri.startswith("sandbox://"):
        return {
            "ok": True,
            "connection_type": "sandbox",
            "database_name": payload.database_name,
            "latency_ms": 0.4,
            "message": "Local sandbox engine available (non-Neo4j testing workspace).",
        }
    return test_neo4j_connection(payload.uri, payload.username, payload.password, payload.database_name)


@router.post("/connect", response_model=DatabaseOut, status_code=status.HTTP_201_CREATED)
def connect_database(
    payload: ConnectDatabaseRequest,
    request: Request,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA])),
    db: Session = Depends(get_db),
):
    conn_type = payload.connection_type or detect_connection_type(payload.uri)
    if conn_type != "sandbox":
        res = test_neo4j_connection(payload.uri, payload.username, payload.password, payload.database_name)
        if not res.get("ok"):
            raise HTTPException(status_code=400, detail=res.get("message", "Could not connect to Neo4j."))

    conn = DatabaseConnection(
        company_id=current_user.company_id,
        created_by=current_user.id,
        name=payload.name.strip(),
        connection_type=conn_type,
        uri=payload.uri.strip(),
        username=payload.username.strip(),
        encrypted_password=encrypt_secret(payload.password),
        database_name=payload.database_name.strip(),
        status="connected",
        schema_status="pending",
        last_connected_at=datetime.now(timezone.utc),
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)

    try:
        _sync_schema(db, conn)
    except Exception:
        conn.schema_status = "error"
        db.commit()
        db.refresh(conn)

    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="database.connected",
        resource_type="database",
        resource_id=conn.id,
        details={"name": conn.name, "connection_type": conn.connection_type, "database_name": conn.database_name},
        ip_address=request.client.host if request.client else None,
    )
    return DatabaseOut.model_validate(conn)


@router.post("/sandbox", response_model=DatabaseOut, status_code=status.HTTP_201_CREATED)
def create_sandbox_workspace(
    payload: CreateSandboxRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA, UserRole.DEVELOPER])),
    db: Session = Depends(get_db),
):
    """Create an explicitly labeled local sandbox graph for testing without an external Neo4j server."""
    conn = DatabaseConnection(
        company_id=current_user.company_id,
        created_by=current_user.id,
        name=payload.name.strip(),
        connection_type="sandbox",
        uri=f"sandbox://local/{payload.dataset}",
        username="sandbox",
        encrypted_password="",
        database_name=payload.dataset,
        status="connected",
        schema_status="pending",
        last_connected_at=datetime.now(timezone.utc),
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)

    seed_sandbox(db, conn, payload.dataset)
    _sync_schema(db, conn)

    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="database.sandbox_created",
        resource_type="database",
        resource_id=conn.id,
        details={"name": conn.name, "dataset": payload.dataset},
    )
    return DatabaseOut.model_validate(conn)


@router.get("", response_model=List[DatabaseOut])
def list_databases(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(DatabaseConnection)
        .filter(DatabaseConnection.company_id == current_user.company_id)
        .order_by(DatabaseConnection.created_at.desc())
        .all()
    )
    return [DatabaseOut.model_validate(r) for r in rows]


@router.post("/{db_id}/disconnect", response_model=DatabaseOut)
def disconnect_database(
    db_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA])),
    db: Session = Depends(get_db),
):
    conn = _get_tenant_db(db, current_user.company_id, db_id)
    conn.status = "disconnected"
    db.commit()
    db.refresh(conn)
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="database.disconnected",
        resource_type="database",
        resource_id=conn.id,
    )
    return DatabaseOut.model_validate(conn)


@router.delete("/{db_id}")
def delete_database(
    db_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA])),
    db: Session = Depends(get_db),
):
    conn = _get_tenant_db(db, current_user.company_id, db_id)
    name = conn.name
    db.delete(conn)
    db.commit()
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="database.deleted",
        resource_type="database",
        resource_id=db_id,
        details={"name": name},
    )
    return {"message": f"Database connection '{name}' removed."}


@router.get("/{db_id}/schema")
def get_schema(
    db_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = _get_tenant_db(db, current_user.company_id, db_id)
    if conn.schema_cache_json:
        cached = json.loads(conn.schema_cache_json)
        return {
            "database_id": conn.id,
            "database_name": conn.name,
            "connection_type": conn.connection_type,
            "schema_status": conn.schema_status,
            "last_schema_sync_at": conn.last_schema_sync_at,
            "schema": cached,
        }
    schema = _sync_schema(db, conn)
    return {
        "database_id": conn.id,
        "database_name": conn.name,
        "connection_type": conn.connection_type,
        "schema_status": conn.schema_status,
        "last_schema_sync_at": conn.last_schema_sync_at,
        "schema": schema,
    }


@router.post("/{db_id}/refresh-schema")
def refresh_schema(
    db_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA, UserRole.DEVELOPER])),
    db: Session = Depends(get_db),
):
    conn = _get_tenant_db(db, current_user.company_id, db_id)
    try:
        schema = _sync_schema(db, conn)
    except Exception as exc:
        conn.schema_status = "error"
        db.commit()
        raise HTTPException(status_code=502, detail=f"Failed to retrieve live schema: {exc}")
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="schema.refreshed",
        resource_type="database",
        resource_id=conn.id,
        details={"node_count": conn.node_count, "relationship_count": conn.relationship_count},
    )
    return {
        "database_id": conn.id,
        "database_name": conn.name,
        "connection_type": conn.connection_type,
        "schema_status": conn.schema_status,
        "last_schema_sync_at": conn.last_schema_sync_at,
        "schema": schema,
    }


# ---------------- File Upload & Import ----------------
@router.post("/upload")
async def upload_files(
    files: List[UploadFile] = File(...),
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA, UserRole.DEVELOPER])),
):
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    uploaded = []
    errors = []

    for f in files:
        content = await f.read()
        if len(content) > max_bytes:
            errors.append({"filename": f.filename, "error": f"Exceeds {settings.MAX_UPLOAD_MB} MB limit."})
            continue
        try:
            meta = save_uploaded_file(current_user.company_id, f.filename or "upload.csv", content)
            uploaded.append(meta)
        except Exception as exc:
            errors.append({"filename": f.filename, "error": str(exc)})

    if not uploaded and errors:
        raise HTTPException(status_code=400, detail=errors[0]["error"])
    return {"files": uploaded, "errors": errors}


@router.post("/import")
def run_import(
    payload: ImportRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA])),
    db: Session = Depends(get_db),
):
    conn = _get_tenant_db(db, current_user.company_id, payload.database_id)
    if not payload.node_mappings and not payload.relationship_mappings:
        raise HTTPException(status_code=400, detail="Provide at least one node or relationship mapping.")

    nodes_by_label: Dict[str, Tuple[str, List[Dict[str, Any]]]] = {}
    rels_by_spec: List[Dict[str, Any]] = []
    total_records = 0

    for nm in payload.node_mappings:
        fdata = load_uploaded_file(current_user.company_id, nm.file_id)
        selected_cols = list(dict.fromkeys([nm.id_column] + nm.properties))
        mapped_rows = [{c: row.get(c) for c in selected_cols if c in row} for row in fdata["rows"]]
        nodes_by_label[nm.label] = (nm.id_column, mapped_rows)
        total_records += len(mapped_rows)

    for rm in payload.relationship_mappings:
        fdata = load_uploaded_file(current_user.company_id, rm.file_id)
        rel_rows = []
        for row in fdata["rows"]:
            props = {c: row.get(c) for c in rm.properties if c in row}
            rel_rows.append({
                "_src": row.get(rm.source_column),
                "_tgt": row.get(rm.target_column),
                "_props": props,
            })
        rels_by_spec.append({
            "rel_type": rm.rel_type,
            "source_label": rm.source_label,
            "source_key": rm.source_key_property,
            "target_label": rm.target_label,
            "target_key": rm.target_key_property,
            "rows": rel_rows,
        })
        total_records += len(rel_rows)

    job = ImportJob(
        company_id=current_user.company_id,
        database_id=conn.id,
        user_id=current_user.id,
        status="running",
        progress_pct=20,
        total_records=total_records,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    try:
        if conn.connection_type == "sandbox":
            ok, fail, errs = batch_import_to_sandbox(db, conn, nodes_by_label, rels_by_spec)
        else:
            pw = decrypt_secret(conn.encrypted_password)
            ok, fail, errs = batch_import_to_neo4j(
                conn.uri, conn.username, pw, conn.database_name, nodes_by_label, rels_by_spec
            )
        _sync_schema(db, conn)

        job.status = "completed"
        job.progress_pct = 100
        job.success_records = ok
        job.failed_records = fail
        job.errors_json = json.dumps(errs[:50])
        job.summary_json = json.dumps({
            "node_labels_imported": list(nodes_by_label.keys()),
            "relationship_types_imported": [r["rel_type"] for r in rels_by_spec],
        })
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(job)
    except Exception as exc:
        job.status = "failed"
        job.progress_pct = 100
        job.failed_records = total_records
        job.errors_json = json.dumps([str(exc)])
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(job)
        raise HTTPException(status_code=500, detail=f"Import failed: {exc}")

    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="database.data_imported",
        resource_type="import_job",
        resource_id=job.id,
        details={"database_id": conn.id, "success": job.success_records, "failed": job.failed_records},
    )
    return {
        "job_id": job.id,
        "status": job.status,
        "progress_pct": job.progress_pct,
        "total_records": job.total_records,
        "success_records": job.success_records,
        "failed_records": job.failed_records,
        "errors": json.loads(job.errors_json or "[]"),
        "summary": json.loads(job.summary_json or "{}"),
    }


@router.get("/import-status/{job_id}")
def get_import_status(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(ImportJob)
        .filter(ImportJob.id == job_id, ImportJob.company_id == current_user.company_id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Import job not found.")
    return {
        "job_id": job.id,
        "database_id": job.database_id,
        "status": job.status,
        "progress_pct": job.progress_pct,
        "total_records": job.total_records,
        "success_records": job.success_records,
        "failed_records": job.failed_records,
        "errors": json.loads(job.errors_json or "[]"),
        "summary": json.loads(job.summary_json or "{}"),
        "created_at": job.created_at,
        "completed_at": job.completed_at,
    }


@router.get("/backup-restore-guide")
def backup_restore_guide(
    database_name: str = "neo4j",
    current_user: User = Depends(get_current_user),
):
    return get_backup_restore_guide(database_name)
