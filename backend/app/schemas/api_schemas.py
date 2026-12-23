from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.entities import UserRole


# ---------------- Auth & Team ----------------
class RegisterRequest(BaseModel):
    company_name: str = Field(..., min_length=2, max_length=200)
    company_email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=200)
    email: Optional[str] = None
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=200)


class InviteMemberRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=200)
    email: str = Field(..., min_length=5, max_length=255)
    role: UserRole = UserRole.DEVELOPER
    password: str = Field(..., min_length=8, max_length=128)


class UpdateMemberRoleRequest(BaseModel):
    role: UserRole


class CompanyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    slug: str
    email: str
    created_at: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    company_id: str
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime
    last_login_at: Optional[datetime] = None
    company: Optional[CompanyOut] = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------------- Databases ----------------
class TestConnectionRequest(BaseModel):
    uri: str = Field(..., min_length=3, max_length=512)
    username: str = Field(default="neo4j", min_length=1, max_length=255)
    password: str = Field(default="", max_length=512)
    database_name: str = Field(default="neo4j", min_length=1, max_length=128)


class ConnectDatabaseRequest(TestConnectionRequest):
    name: str = Field(..., min_length=2, max_length=200)
    connection_type: Optional[str] = None  # auto-detected if omitted


class CreateSandboxRequest(BaseModel):
    name: str = Field(default="Enterprise Sales Sandbox", min_length=2, max_length=200)
    dataset: str = Field(default="ecommerce")  # "ecommerce", "movies", "engineering", "empty"


class DatabaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    company_id: str
    name: str
    connection_type: str
    uri: str
    username: str
    database_name: str
    status: str
    schema_status: str
    node_count: int
    relationship_count: int
    last_connected_at: Optional[datetime] = None
    last_schema_sync_at: Optional[datetime] = None
    created_at: datetime


# ---------------- Import ----------------
class NodeMapping(BaseModel):
    file_id: str
    label: str = Field(..., min_length=1, max_length=120)
    id_column: str = Field(..., min_length=1, max_length=120)
    properties: List[str] = Field(default_factory=list)


class RelationshipMapping(BaseModel):
    file_id: str
    rel_type: str = Field(..., min_length=1, max_length=120)
    source_label: str = Field(..., min_length=1, max_length=120)
    source_column: str = Field(..., min_length=1, max_length=120)
    source_key_property: str = Field(..., min_length=1, max_length=120)
    target_label: str = Field(..., min_length=1, max_length=120)
    target_column: str = Field(..., min_length=1, max_length=120)
    target_key_property: str = Field(..., min_length=1, max_length=120)
    properties: List[str] = Field(default_factory=list)


class ImportRequest(BaseModel):
    database_id: str
    node_mappings: List[NodeMapping] = Field(default_factory=list)
    relationship_mappings: List[RelationshipMapping] = Field(default_factory=list)


# ---------------- AI / Cypher ----------------
class GenerateQueryRequest(BaseModel):
    database_id: str
    question: str = Field(..., min_length=2, max_length=2000)
    num_beams: int = Field(default=4, ge=1, le=8)
    allow_schema_fallback: bool = True


class ValidateQueryRequest(BaseModel):
    cypher: str = Field(..., min_length=1, max_length=8000)
    allow_writes: bool = False


class ExecuteQueryRequest(BaseModel):
    database_id: str
    cypher: str = Field(..., min_length=1, max_length=8000)
    question: Optional[str] = ""
    generation_mode: Optional[str] = "manual"
    parameters: Dict[str, Any] = Field(default_factory=dict)
    limit: int = Field(default=200, ge=1, le=1000)
    allow_writes: bool = False


class TokenizerPreviewRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    question: Optional[str] = None
    schema_text: Optional[str] = None


class ToolCallRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    selected_tools: Optional[List[str]] = None


class ValidateToolCallRequest(BaseModel):
    tool_name: str
    arguments: Dict[str, Any]


# ---------------- History ----------------
class HistoryCreateRequest(BaseModel):
    database_id: Optional[str] = None
    database_name: str = ""
    question: str = Field(..., min_length=1, max_length=4000)
    cypher: str = Field(..., min_length=1, max_length=8000)
    generation_mode: str = "manual"
    status: str = "generated"
    record_count: int = 0
    duration_ms: float = 0.0
    error_message: Optional[str] = None
    is_saved: bool = False
    label: Optional[str] = None


class HistorySaveToggleRequest(BaseModel):
    is_saved: bool
    label: Optional[str] = None
