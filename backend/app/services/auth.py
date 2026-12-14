"""Supabase JWT verification and the ``require_auth`` decorator.

The API accepts ONLY Supabase-issued HS256 JWTs (the project JWT secret from
``Settings → API``). The verified ``sub`` claim (the authenticated user id) is
the ONLY identity the API trusts — request bodies can never assert who they
are. Plaintext passwords and private keys are never involved here.
"""

import re
import uuid
from functools import wraps

import jwt
from flask import g, jsonify, request

_UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")


class AuthError(Exception):
    """Raised for any authentication failure (mapped to 401)."""


def _jwt_secret() -> str:
    from flask import current_app

    secret = current_app.config.get("SUPABASE_JWT_SECRET", "")
    if not secret:
        raise AuthError("authentication is not configured")
    return secret


def verify_token(token: str) -> dict:
    """Verify a Supabase access token and return its claims.

    Raises AuthError for anything invalid: bad signature, expiry, wrong
    subject format, or a non-``authenticated`` role claim (e.g. ``anon``).
    """
    if not token or len(token) > 4096:
        raise AuthError("missing token")
    try:
        claims = jwt.decode(
            token,
            _jwt_secret(),
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "role"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("token expired") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthError("invalid token") from exc

    sub = claims.get("sub", "")
    role = claims.get("role", "")
    if not isinstance(sub, str) or not _UUID_RE.match(sub):
        raise AuthError("invalid token subject")
    if role != "authenticated":
        raise AuthError("insufficient privileges")
    return claims


def require_auth(view):
    """Decorator: require a valid Supabase JWT; expose ``g.user_id``/``g.claims``."""

    @wraps(view)
    def wrapped(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify(error={"code": "unauthorized", "message": "Authentication required."}), 401
        try:
            claims = verify_token(header[len("Bearer ") :].strip())
        except AuthError:
            return (
                jsonify(
                    error={
                        "code": "unauthorized",
                        "message": "Invalid or expired credentials.",
                    }
                ),
                401,
            )
        g.user_id = claims["sub"]
        g.claims = claims
        return view(*args, **kwargs)

    return wrapped


def current_user_id() -> str:
    """The authenticated UUID as a string (valid after ``require_auth``)."""
    uid = g.get("user_id")
    assert uid and _UUID_RE.match(uid)
    return str(uuid.UUID(uid))
