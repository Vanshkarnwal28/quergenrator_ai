from __future__ import annotations

import json
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.entities import AuditLog, User


def log_audit(
    db: Session,
    *,
    company_id: str,
    user: Optional[User] = None,
    user_email: Optional[str] = None,
    action: str,
    resource_type: str = "",
    resource_id: Optional[str] = None,
    status: str = "ok",
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> AuditLog:
    entry = AuditLog(
        company_id=company_id,
        user_id=user.id if user else None,
        user_email=user.email if user else (user_email or "system"),
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        status=status,
        details_json=json.dumps(details or {}, default=str),
        ip_address=ip_address,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
