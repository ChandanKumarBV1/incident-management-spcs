# Authentication router with role-based access
# Co-authored with CoCo
import hashlib
import secrets
import logging
from fastapi import APIRouter, HTTPException, Header
from typing import Optional
from app.models.schemas import UserLogin, UserResponse, TokenResponse
from app.database import execute_query, execute_single, get_connection

logger = logging.getLogger(__name__)

router = APIRouter()

# Simple token store (in production use Redis/JWT)
active_tokens = {}


def get_current_user(x_token: Optional[str] = Header(None)):
    if not x_token or x_token not in active_tokens:
        raise HTTPException(status_code=401, detail="Invalid or missing token")
    return active_tokens[x_token]


@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin):
    try:
        user = execute_single(
            "SELECT * FROM INCIDENT_MGMT.APP.USERS WHERE USERNAME = %s AND IS_ACTIVE = TRUE",
            (credentials.username.upper(),),
        )
    except Exception as e:
        logger.error(f"Database error during login: {e}")
        raise HTTPException(status_code=500, detail=f"Database connection error: {str(e)}")
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = secrets.token_hex(32)
    active_tokens[token] = {
        "username": user["USERNAME"],
        "display_name": user["DISPLAY_NAME"],
        "email": user["EMAIL"],
        "role": user["ROLE"],
        "department": user["DEPARTMENT"],
    }

    # Log login
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "UPDATE INCIDENT_MGMT.APP.USERS SET LAST_LOGIN = CURRENT_TIMESTAMP() WHERE USERNAME = %s",
            (credentials.username.upper(),),
        )
        cur.execute(
            "INSERT INTO INCIDENT_MGMT.AUDIT.LOGIN_HISTORY (USERNAME, IP_ADDRESS) VALUES (%s, %s)",
            (credentials.username.upper(), "SPCS"),
        )
        conn.commit()
    finally:
        conn.close()

    return TokenResponse(
        access_token=token,
        user=UserResponse(
            username=user["USERNAME"],
            display_name=user["DISPLAY_NAME"],
            email=user["EMAIL"],
            role=user["ROLE"],
            department=user["DEPARTMENT"],
        ),
    )


@router.post("/logout")
def logout(x_token: Optional[str] = Header(None)):
    if x_token and x_token in active_tokens:
        del active_tokens[x_token]
    return {"message": "Logged out"}


@router.get("/me")
def get_me(x_token: Optional[str] = Header(None)):
    user = get_current_user(x_token)
    return {"user": user}
