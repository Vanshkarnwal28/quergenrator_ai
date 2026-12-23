from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    COMPANY_ADMIN = "Company Admin"
    DBA = "Database Administrator"
    DEVELOPER = "Developer"
    VIEWER = "Viewer"


class Company(Base):
    __tablename__ = "companies"

    id = Column(String(36), primary_key=True, default=_uuid)
    name = Column(String(200), nullable=False)
    slug = Column(String(220), unique=True, nullable=False, index=True)
    email = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    users = relationship("User", back_populates="company", cascade="all, delete-orphan")
    databases = relationship("DatabaseConnection", back_populates="company", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(200), nullable=False)
    password_hash = Column(String(512), nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.DEVELOPER)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    last_login_at = Column(DateTime(timezone=True), nullable=True)

    company = relationship("Company", back_populates="users")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(String(36), primary_key=True, default=_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class DatabaseConnection(Base):
    __tablename__ = "database_connections"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    name = Column(String(200), nullable=False)
    connection_type = Column(String(50), nullable=False)  # "aura", "self_hosted", "sandbox"
    uri = Column(String(512), nullable=False)
    username = Column(String(255), nullable=False, default="neo4j")
    encrypted_password = Column(Text, nullable=False, default="")
    database_name = Column(String(128), nullable=False, default="neo4j")

    status = Column(String(32), nullable=False, default="connected")  # connected, disconnected, error
    schema_status = Column(String(32), nullable=False, default="pending")  # synced, pending, error
    schema_cache_json = Column(Text, nullable=True)
    node_count = Column(Integer, nullable=False, default=0)
    relationship_count = Column(Integer, nullable=False, default=0)

    last_connected_at = Column(DateTime(timezone=True), nullable=True)
    last_schema_sync_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    company = relationship("Company", back_populates="databases")


class QueryHistory(Base):
    __tablename__ = "query_history"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    database_id = Column(String(36), ForeignKey("database_connections.id", ondelete="SET NULL"), nullable=True, index=True)
    database_name = Column(String(200), nullable=False, default="")

    question = Column(Text, nullable=False)
    cypher = Column(Text, nullable=False)
    generation_mode = Column(String(64), nullable=False, default="schema_rule_fallback")
    status = Column(String(32), nullable=False, default="success")  # success, error, blocked, generated
    record_count = Column(Integer, nullable=False, default=0)
    duration_ms = Column(Float, nullable=False, default=0.0)
    error_message = Column(Text, nullable=True)
    is_saved = Column(Boolean, default=False, nullable=False)
    label = Column(String(200), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    user_email = Column(String(255), nullable=False, default="system")
    action = Column(String(120), nullable=False, index=True)
    resource_type = Column(String(80), nullable=False, default="")
    resource_id = Column(String(64), nullable=True)
    status = Column(String(32), nullable=False, default="ok")
    details_json = Column(Text, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class ImportJob(Base):
    __tablename__ = "import_jobs"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    database_id = Column(String(36), ForeignKey("database_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    status = Column(String(32), nullable=False, default="queued")  # queued, running, completed, failed
    progress_pct = Column(Integer, nullable=False, default=0)
    total_records = Column(Integer, nullable=False, default=0)
    success_records = Column(Integer, nullable=False, default=0)
    failed_records = Column(Integer, nullable=False, default=0)
    errors_json = Column(Text, nullable=True)
    summary_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)


class SandboxNode(Base):
    """Tenant-isolated local graph store for explicit sandbox workspaces only."""

    __tablename__ = "sandbox_nodes"
    __table_args__ = (
        UniqueConstraint("database_id", "node_key", name="uq_sandbox_node_db_key"),
    )

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    database_id = Column(String(36), ForeignKey("database_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    node_key = Column(String(255), nullable=False)
    label = Column(String(120), nullable=False, index=True)
    properties_json = Column(Text, nullable=False, default="{}")


class SandboxEdge(Base):
    __tablename__ = "sandbox_edges"

    id = Column(String(36), primary_key=True, default=_uuid)
    company_id = Column(String(36), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    database_id = Column(String(36), ForeignKey("database_connections.id", ondelete="CASCADE"), nullable=False, index=True)
    rel_type = Column(String(120), nullable=False, index=True)
    source_node_id = Column(String(36), ForeignKey("sandbox_nodes.id", ondelete="CASCADE"), nullable=False, index=True)
    target_node_id = Column(String(36), ForeignKey("sandbox_nodes.id", ondelete="CASCADE"), nullable=False, index=True)
    properties_json = Column(Text, nullable=False, default="{}")
