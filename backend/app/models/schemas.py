# Pydantic models for request/response validation
# Co-authored with CoCo
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class IncidentCreate(BaseModel):
    title: str
    description: Optional[str] = None
    severity: str = "MEDIUM"
    priority: str = "P3"
    category: Optional[str] = None
    assigned_to: Optional[str] = None


class IncidentClose(BaseModel):
    remarks: str
    resolution_notes: Optional[str] = None
    status: str = "CLOSED"


class IncidentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    severity: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    category: Optional[str] = None
    assigned_to: Optional[str] = None


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    username: str
    display_name: Optional[str]
    email: Optional[str]
    role: str
    department: Optional[str]


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
