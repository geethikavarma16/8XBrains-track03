"""Password hashing (PBKDF2-HMAC-SHA256) and signed bearer token utilities."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass
from typing import Optional

from app.core.config import get_settings

PBKDF2_ITERATIONS = 210_000
SALT_BYTES = 16


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random salt."""
    if not plain_password or len(plain_password) < 6:
        raise ValueError("Password must be at least 6 characters long.")
    salt = secrets.token_bytes(SALT_BYTES)
    derived = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    salt_b64 = base64.urlsafe_b64encode(salt).decode("ascii")
    hash_b64 = base64.urlsafe_b64encode(derived).decode("ascii")
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt_b64}${hash_b64}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored hash using constant-time compare."""
    if not plain_password or not stored_hash:
        return False
    try:
        scheme, iter_str, salt_b64, expected_b64 = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = base64.urlsafe_b64decode(salt_b64.encode("ascii"))
        expected = base64.urlsafe_b64decode(expected_b64.encode("ascii"))
    except (ValueError, TypeError):
        return False

    derived = hashlib.pbkdf2_hmac(
        "sha256",
        plain_password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(derived, expected)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode((encoded + padding).encode("ascii"))


@dataclass(frozen=True)
class TokenPayload:
    sub: str  # user_id
    jti: str  # unique token identifier for logout revocation
    iat: int
    exp: int


def issue_access_token(
    user_id: str,
    expires_minutes: Optional[int] = None,
    secret_key: Optional[str] = None,
) -> tuple[str, TokenPayload]:
    """Create a compact HMAC-SHA256 signed JWT-compatible access token."""
    settings = get_settings()
    key = (secret_key or settings.secret_key).encode("utf-8")
    ttl_min = expires_minutes if expires_minutes is not None else settings.access_token_expire_minutes
    now = int(time.time())
    payload = TokenPayload(
        sub=user_id,
        jti=secrets.token_urlsafe(16),
        iat=now,
        exp=now + max(1, ttl_min) * 60,
    )
    header_segment = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_segment = _b64url_encode(
        json.dumps(
            {"sub": payload.sub, "jti": payload.jti, "iat": payload.iat, "exp": payload.exp},
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header_segment}.{payload_segment}".encode("ascii")
    signature = hmac.new(key, signing_input, hashlib.sha256).digest()
    token = f"{header_segment}.{payload_segment}.{_b64url_encode(signature)}"
    return token, payload


def decode_access_token(token: str, secret_key: Optional[str] = None) -> TokenPayload:
    """Validate token signature and expiration. Raises ValueError on any failure."""
    settings = get_settings()
    key = (secret_key or settings.secret_key).encode("utf-8")
    parts = token.strip().split(".")
    if len(parts) != 3:
        raise ValueError("Malformed authentication token.")
    header_segment, payload_segment, sig_segment = parts
    signing_input = f"{header_segment}.{payload_segment}".encode("ascii")
    expected_sig = hmac.new(key, signing_input, hashlib.sha256).digest()
    try:
        actual_sig = _b64url_decode(sig_segment)
    except (ValueError, TypeError) as exc:
        raise ValueError("Invalid token encoding.") from exc
    if not hmac.compare_digest(actual_sig, expected_sig):
        raise ValueError("Invalid token signature.")

    try:
        raw = json.loads(_b64url_decode(payload_segment).decode("utf-8"))
        sub = str(raw["sub"])
        jti = str(raw["jti"])
        iat = int(raw["iat"])
        exp = int(raw["exp"])
    except (KeyError, ValueError, TypeError, json.JSONDecodeError) as exc:
        raise ValueError("Invalid token payload.") from exc

    if int(time.time()) >= exp:
        raise ValueError("Authentication token has expired.")
    return TokenPayload(sub=sub, jti=jti, iat=iat, exp=exp)
