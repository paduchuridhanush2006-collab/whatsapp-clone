"""Security middleware.

- Per-request IDs for traceability (echoed as X-Request-Id, never containing
  user data).
- Strict CORS allow-list; disallowed origins receive no CORS headers at all.
- Hardened HTTP security headers on every response.
"""

import uuid

from flask import Flask, g, make_response, request


def _origin_allowed(origin: str, allowed: tuple) -> bool:
    """Exact match, or prefix match when an allow-list entry ends with '*'."""
    for entry in allowed:
        if entry.endswith("*"):
            if origin.startswith(entry[:-1]):
                return True
        elif origin == entry:
            return True
    return False


def register_security_middleware(app: Flask) -> None:
    """Attach request-ID + CORS handling and security headers."""

    @app.before_request
    def _request_context():
        g.request_id = uuid.uuid4().hex[:16]

        origin = request.headers.get("Origin", "")
        if origin and _origin_allowed(origin, app.config["ALLOWED_ORIGINS"]):
            g.cors_allowed_origin = origin

        # Answer CORS preflight here so unauthorized origins get nothing.
        if request.method == "OPTIONS":
            return make_response("", 204)
        return None

    @app.after_request
    def _apply_headers(response):
        # Hardened headers (API responses only need a restrictive CSP).
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=(), payment=()"
        )
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        )
        response.headers["X-Request-Id"] = g.get("request_id", "")

        forwarded_proto = (
            request.headers.get("X-Forwarded-Proto", "").split(",")[0].strip()
        )
        if request.is_secure or forwarded_proto == "https":
            response.headers["Strict-Transport-Security"] = (
                "max-age=63072000; includeSubDomains"
            )

        # CORS: echo only allow-listed origins, and vary caches on Origin.
        allowed_origin = g.get("cors_allowed_origin")
        if allowed_origin:
            response.headers["Access-Control-Allow-Origin"] = allowed_origin
            response.headers["Vary"] = "Origin"
            response.headers["Access-Control-Allow-Methods"] = (
                "GET, POST, PATCH, DELETE, OPTIONS"
            )
            response.headers["Access-Control-Allow-Headers"] = (
                "Authorization, Content-Type, X-Request-Id"
            )
            response.headers["Access-Control-Max-Age"] = "600"
        return response
