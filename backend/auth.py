"""
Waste2Wealth AI — Authentication & Role-Based Access Control
Stateless HMAC-SHA256 signed bearer tokens (stdlib only, zero weak defaults).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database import db_session, row_to_dict
from permissions import get_permissions_for_role, role_has_permission

_EPHEMERAL_SECRET = secrets.token_hex(32)
TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 hours
security = HTTPBearer(auto_error=False)


def _secret() -> bytes:
    return os.getenv("W2W_SECRET_KEY", _EPHEMERAL_SECRET).encode("utf-8")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode((data + pad).encode("ascii"))


def create_access_token(user: dict[str, Any]) -> str:
    payload = {
        "sub": user["id"],
        "email": user["email"],
        "role": user["role"],
        "org_id": user["organization_id"],
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    raw = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = _b64url_encode(hmac.new(_secret(), raw.encode("ascii"), hashlib.sha256).digest())
    return f"{raw}.{sig}"


def decode_access_token(token: str) -> dict[str, Any]:
    if "." not in token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed authentication token")
    raw, sig = token.split(".", 1)
    expected = _b64url_encode(hmac.new(_secret(), raw.encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token")
    try:
        payload = json.loads(_b64url_decode(raw).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Corrupted token payload") from exc
    if payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired — please sign in again")
    return payload


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict[str, Any]:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    payload = decode_access_token(credentials.credentials)
    with db_session() as conn:
        user = row_to_dict(
            conn.execute(
                """
                SELECT u.id, u.email, u.full_name, u.role, u.organization_id, u.is_demo,
                       u.account_status,
                       o.name AS organization_name, o.industry_type, o.city, o.state,
                       o.approval_status
                FROM users u
                JOIN organizations o ON o.id = u.organization_id
                WHERE u.id = ?
                """,
                (payload["sub"],),
            ).fetchone()
        )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found")
    if user.get("account_status") == "suspended":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account is suspended. Contact platform administration.")
    user["permissions"] = sorted(get_permissions_for_role(user["role"]))
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict[str, Any] | None:
    if not credentials:
        return None
    try:
        return get_current_user(credentials)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    def _checker(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Action requires one of the following roles: {', '.join(allowed_roles)}",
            )
        return user

    return _checker


def require_permission(permission: str):
    def _checker(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if not role_has_permission(user["role"], permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user['role']}' lacks required permission '{permission}'.",
            )
        return user

    return _checker
