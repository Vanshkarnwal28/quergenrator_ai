from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    verify_password,
)
from app.models.entities import Company, PasswordResetToken, User, UserRole
from app.schemas.api_schemas import (
    AuthResponse,
    ForgotPasswordRequest,
    InviteMemberRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UpdateMemberRoleRequest,
    UpdateProfileRequest,
    UserOut,
)
from app.services.audit_service import log_audit
from app.services.email_service import is_smtp_configured, send_password_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return base


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register_company(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    user_email = (payload.email or payload.company_email).strip().lower()
    company_email = payload.company_email.strip().lower()

    if db.query(User).filter(User.email == user_email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    base_slug = _slugify(payload.company_name)
    slug = base_slug
    suffix = 1
    while db.query(Company).filter(Company.slug == slug).first():
        suffix += 1
        slug = f"{base_slug}-{suffix}"

    company = Company(
        name=payload.company_name.strip(),
        slug=slug,
        email=company_email,
    )
    db.add(company)
    db.flush()

    user = User(
        company_id=company.id,
        email=user_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=UserRole.COMPANY_ADMIN,
        is_active=True,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(company)
    db.refresh(user)

    log_audit(
        db,
        company_id=company.id,
        user=user,
        action="company.register",
        resource_type="company",
        resource_id=company.id,
        details={"company_name": company.name},
        ip_address=request.client.host if request.client else None,
    )

    token = create_access_token({"sub": user.id, "company_id": company.id, "role": user.role.value})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled. Contact your Company Admin.")

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    log_audit(
        db,
        company_id=user.company_id,
        user=user,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
        ip_address=request.client.host if request.client else None,
    )

    token = create_access_token({"sub": user.id, "company_id": user.company_id, "role": user.role.value})
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.full_name = payload.full_name.strip()
    db.commit()
    db.refresh(current_user)
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="user.profile_update",
        resource_type="user",
        resource_id=current_user.id,
    )
    return UserOut.model_validate(current_user)


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    # Always return generic message to avoid email enumeration
    if not user:
        return {"message": "If an account exists for that email, a reset link has been generated."}

    raw_token = generate_reset_token()
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
    )
    db.commit()
    log_audit(
        db,
        company_id=user.company_id,
        user=user,
        action="auth.password_reset_requested",
        resource_type="user",
        resource_id=user.id,
    )
    sent = send_password_reset_email(user.email, raw_token)
    if sent:
        return {"message": "If an account exists for that email, a password reset link has been sent."}
    return {
        "message": "If an account exists for that email, a reset token has been generated (valid 30 minutes).",
        "dev_reset_notice": (
            "SMTP delivery is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD in .env to send emails."
            if not is_smtp_configured()
            else "SMTP delivery failed — check server logs and SMTP credentials."
        ),
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.token.encode()).hexdigest()
    record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used == False)
        .first()
    )
    if not record or record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token.")

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    record.used = True
    db.commit()
    log_audit(
        db,
        company_id=user.company_id,
        user=user,
        action="auth.password_reset_completed",
        resource_type="user",
        resource_id=user.id,
    )
    return {"message": "Password updated successfully."}


# ---------------- Team Management (Tenant-isolated RBAC) ----------------
@router.get("/team", response_model=List[UserOut])
def list_team_members(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    members = (
        db.query(User)
        .filter(User.company_id == current_user.company_id)
        .order_by(User.created_at.asc())
        .all()
    )
    return [UserOut.model_validate(m) for m in members]


@router.post("/team", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def add_team_member(
    payload: InviteMemberRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email is already registered.")
    member = User(
        company_id=current_user.company_id,
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="team.member_added",
        resource_type="user",
        resource_id=member.id,
        details={"email": member.email, "role": member.role.value},
    )
    return UserOut.model_validate(member)


@router.patch("/team/{member_id}/role", response_model=UserOut)
def update_member_role(
    member_id: str,
    payload: UpdateMemberRoleRequest,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: Session = Depends(get_db),
):
    member = (
        db.query(User)
        .filter(User.id == member_id, User.company_id == current_user.company_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found in your workspace.")
    if member.id == current_user.id and payload.role != UserRole.COMPANY_ADMIN:
        raise HTTPException(status_code=400, detail="You cannot demote your own Company Admin account.")
    member.role = payload.role
    db.commit()
    db.refresh(member)
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="team.role_updated",
        resource_type="user",
        resource_id=member.id,
        details={"new_role": member.role.value},
    )
    return UserOut.model_validate(member)


@router.delete("/team/{member_id}")
def remove_team_member(
    member_id: str,
    current_user: User = Depends(require_roles([UserRole.COMPANY_ADMIN])),
    db: Session = Depends(get_db),
):
    member = (
        db.query(User)
        .filter(User.id == member_id, User.company_id == current_user.company_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Team member not found in your workspace.")
    if member.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account.")
    db.delete(member)
    db.commit()
    log_audit(
        db,
        company_id=current_user.company_id,
        user=current_user,
        action="team.member_removed",
        resource_type="user",
        resource_id=member_id,
    )
    return {"message": "Team member removed."}
