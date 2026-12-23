from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.entities import AuditLog, QueryHistory, User, UserRole
from app.schemas.api_schemas import HistoryCreateRequest, HistorySaveToggleRequest

router = APIRouter(tags=["History & Audit"])


@router.get("/history")
def list_history(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    saved_only: bool = Query(default=False),
    database_id: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(QueryHistory).filter(QueryHistory.company_id == current_user.company_id)
    if current_user.role == UserRole.VIEWER:
        q = q.filter(or_(QueryHistory.user_id == current_user.id, QueryHistory.is_saved == True))
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(or_(QueryHistory.question.ilike(term), QueryHistory.cypher.ilike(term), QueryHistory.database_name.ilike(term)))
    if status_filter and status_filter != "all":
        q = q.filter(QueryHistory.status == status_filter)
    if saved_only:
        q = q.filter(QueryHistory.is_saved == True)
    if database_id:
        q = q.filter(QueryHistory.database_id == database_id)

    rows = q.order_by(QueryHistory.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "database_id": r.database_id,
            "database_name": r.database_name,
            "question": r.question,
            "cypher": r.cypher,
            "generation_mode": r.generation_mode,
            "status": r.status,
            "record_count": r.record_count,
            "duration_ms": r.duration_ms,
            "error_message": r.error_message,
            "is_saved": r.is_saved,
            "label": r.label,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/history", status_code=status.HTTP_201_CREATED)
def create_history_entry(
    payload: HistoryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = QueryHistory(
        company_id=current_user.company_id,
        user_id=current_user.id,
        database_id=payload.database_id,
        database_name=payload.database_name,
        question=payload.question,
        cypher=payload.cypher,
        generation_mode=payload.generation_mode,
        status=payload.status,
        record_count=payload.record_count,
        duration_ms=payload.duration_ms,
        error_message=payload.error_message,
        is_saved=payload.is_saved,
        label=payload.label,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {"id": entry.id, "is_saved": entry.is_saved, "created_at": entry.created_at}


@router.patch("/history/{history_id}/save")
def toggle_save_query(
    history_id: str,
    payload: HistorySaveToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = (
        db.query(QueryHistory)
        .filter(QueryHistory.id == history_id, QueryHistory.company_id == current_user.company_id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="History record not found.")
    entry.is_saved = payload.is_saved
    if payload.label is not None:
        entry.label = payload.label
    db.commit()
    return {"id": entry.id, "is_saved": entry.is_saved, "label": entry.label}


@router.delete("/history/{history_id}")
def delete_history(
    history_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = (
        db.query(QueryHistory)
        .filter(QueryHistory.id == history_id, QueryHistory.company_id == current_user.company_id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="History record not found.")
    if current_user.role not in (UserRole.COMPANY_ADMIN, UserRole.DBA) and entry.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own query history.")
    db.delete(entry)
    db.commit()
    return {"message": "History entry deleted."}


@router.get("/audit-logs")
def list_audit_logs(
    action: Optional[str] = Query(default=None),
    limit: int = Query(default=150, ge=1, le=500),
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN, UserRole.DBA, UserRole.DEVELOPER])),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).filter(AuditLog.company_id == current_user.company_id)
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action.strip()}%"))
    logs = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": l.id,
            "user_email": l.user_email,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "status": l.status,
            "details": json.loads(l.details_json or "{}"),
            "ip_address": l.ip_address,
            "created_at": l.created_at,
        }
        for l in logs
    ]
