from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import decrypt_secret
from app.models.entities import DatabaseConnection, QueryHistory, User, UserRole
from app.schemas.api_schemas import (
    ExecuteQueryRequest,
    GenerateQueryRequest,
    TokenizerPreviewRequest,
    ToolCallRequest,
    ValidateQueryRequest,
    ValidateToolCallRequest,
)
from app.services.audit_service import log_audit
from app.services.cypher_tokenizer import analyze_encoding, build_flan_t5_input
from app.services.cypher_validator import validate_cypher
from app.services.flan_t5_service import flan_t5_service
from app.services.neo4j_service import execute_neo4j_query, fetch_neo4j_schema, format_schema_for_model
from app.services.qwen_tool_service import qwen_tool_service
from app.services.sandbox_graph import execute_sandbox_cypher, get_sandbox_schema

router = APIRouter(prefix="/ai", tags=["AI & Query Execution"])


def _load_db_and_schema(db: Session, company_id: str, database_id: str):
    conn = (
        db.query(DatabaseConnection)
        .filter(DatabaseConnection.id == database_id, DatabaseConnection.company_id == company_id)
        .first()
    )
    if not conn:
        raise HTTPException(status_code=404, detail="Database connection not found in your workspace.")
    if conn.status == "disconnected":
        raise HTTPException(status_code=400, detail="This database is currently disconnected.")

    if conn.schema_cache_json:
        schema = json.loads(conn.schema_cache_json)
    elif conn.connection_type == "sandbox":
        schema = get_sandbox_schema(db, conn)
        conn.schema_cache_json = json.dumps(schema)
        db.commit()
    else:
        pw = decrypt_secret(conn.encrypted_password)
        schema = fetch_neo4j_schema(conn.uri, conn.username, pw, conn.database_name)
        conn.schema_cache_json = json.dumps(schema)
        db.commit()

    schema_text = schema.get("schema_text") or format_schema_for_model(schema)
    return conn, schema, schema_text


@router.get("/model-info")
def get_model_info(current_user: User = Depends(get_current_user)):
    return {
        "flan_t5": flan_t5_service.get_status(),
        "qwen_toolrouter": qwen_tool_service.get_status(),
    }


@router.post("/load-model")
def load_flan_t5_model(
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA])),
    db: Session = Depends(get_db),
):
    ok, msg = flan_t5_service.load_model()
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="model.load_attempt",
        resource_type="model",
        resource_id="flan-t5-base-lora",
        status="ok" if ok else "error",
        details={"message": msg},
    )
    return {"loaded": ok, "message": msg, "status": flan_t5_service.get_status()}


@router.post("/tokenizer-preview")
def tokenizer_preview(
    payload: TokenizerPreviewRequest,
    current_user: User = Depends(get_current_user),
):
    result = analyze_encoding(payload.text)
    if payload.question is not None and payload.schema_text is not None:
        result["model_input_prompt"] = build_flan_t5_input(payload.question, payload.schema_text)
    return result


@router.post("/generate")
def generate_cypher(
    payload: GenerateQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn, schema, schema_text = _load_db_and_schema(db, current_user.company_id, payload.database_id)
    result = flan_t5_service.generate(
        question=payload.question,
        schema_text=schema_text,
        schema_dict=schema,
        num_beams=payload.num_beams,
        allow_schema_fallback=payload.allow_schema_fallback,
    )
    result["database_id"] = conn.id
    result["database_name"] = conn.name
    result["connection_type"] = conn.connection_type
    result["schema_text"] = schema_text
    return result


@router.post("/validate")
def validate_query(
    payload: ValidateQueryRequest,
    current_user: User = Depends(get_current_user),
):
    # Viewers can only validate read-only queries
    allow_writes = payload.allow_writes and current_user.role in (UserRole.COMPANY_ADMIN, UserRole.DBA)
    return validate_cypher(payload.cypher, allow_writes=allow_writes)


@router.post("/execute")
def execute_query(
    payload: ExecuteQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = (
        db.query(DatabaseConnection)
        .filter(DatabaseConnection.id == payload.database_id, DatabaseConnection.company_id == current_user.company_id)
        .first()
    )
    if not conn:
        raise HTTPException(status_code=404, detail="Database connection not found in your workspace.")
    if conn.status == "disconnected":
        raise HTTPException(status_code=400, detail="Database is disconnected. Reconnect before executing queries.")

    # Enforce RBAC write permissions
    can_write = payload.allow_writes and current_user.role in (UserRole.COMPANY_ADMIN, UserRole.DBA)
    validation = validate_cypher(payload.cypher, allow_writes=can_write)
    if not validation["valid"]:
        hist = QueryHistory(
            company_id=current_user.company_id,
            user_id=current_user.id,
            database_id=conn.id,
            database_name=conn.name,
            question=payload.question or payload.cypher,
            cypher=payload.cypher,
            generation_mode=payload.generation_mode or "manual",
            status="blocked",
            error_message="; ".join(validation["errors"]),
        )
        db.add(hist)
        db.commit()
        log_audit(
            db,
            company_id=current_user.company_id,
            user=current_user,
            action="query.blocked",
            resource_type="database",
            resource_id=conn.id,
            status="blocked",
            details={"errors": validation["errors"], "cypher": payload.cypher[:400]},
        )
        raise HTTPException(status_code=403, detail={"message": "Query blocked by safety validator.", "validation": validation})

    try:
        if conn.connection_type == "sandbox":
            exec_res = execute_sandbox_cypher(
                db,
                conn,
                validation["sanitized_cypher"],
                parameters=payload.parameters,
                limit=payload.limit,
            )
        else:
            pw = decrypt_secret(conn.encrypted_password)
            exec_res = execute_neo4j_query(
                conn.uri,
                conn.username,
                pw,
                conn.database_name,
                validation["sanitized_cypher"],
                parameters=payload.parameters,
                limit=payload.limit,
                allow_writes=can_write,
            )
    except Exception as exc:
        hist = QueryHistory(
            company_id=current_user.company_id,
            user_id=current_user.id,
            database_id=conn.id,
            database_name=conn.name,
            question=payload.question or payload.cypher,
            cypher=payload.cypher,
            generation_mode=payload.generation_mode or "manual",
            status="error",
            error_message=str(exc),
        )
        db.add(hist)
        db.commit()
        raise HTTPException(status_code=400, detail=str(exc))

    hist = QueryHistory(
        company_id=current_user.company_id,
        user_id=current_user.id,
        database_id=conn.id,
        database_name=conn.name,
        question=payload.question or "(manual Cypher)",
        cypher=exec_res["executed_cypher"],
        generation_mode=payload.generation_mode or "manual",
        status="success",
        record_count=exec_res["record_count"],
        duration_ms=exec_res["duration_ms"],
    )
    db.add(hist)
    db.commit()
    db.refresh(hist)

    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="query.executed",
        resource_type="database",
        resource_id=conn.id,
        details={
            "records": exec_res["record_count"],
            "duration_ms": exec_res["duration_ms"],
            "source": exec_res["source"],
        },
    )

    return {
        "history_id": hist.id,
        "status": "success",
        "database_id": conn.id,
        "database_name": conn.name,
        "connection_type": conn.connection_type,
        "validation": validation,
        **exec_res,
    }


# ---------------- Optional Qwen2.5-7B ToolRouter MCP Endpoints ----------------
@router.get("/tools")
def list_mcp_tools(current_user: User = Depends(get_current_user)):
    return {
        "status": qwen_tool_service.get_status(),
        "tools": qwen_tool_service.list_tools(),
    }


@router.post("/tools/route")
def route_tool_call(
    payload: ToolCallRequest,
    current_user: User = Depends(get_current_user),
):
    return qwen_tool_service.route_tool_call(payload.query, payload.selected_tools)


@router.post("/tools/validate")
def validate_tool_call(
    payload: ValidateToolCallRequest,
    current_user: User = Depends(get_current_user),
):
    return qwen_tool_service.validate_call(payload.tool_name, payload.arguments)
