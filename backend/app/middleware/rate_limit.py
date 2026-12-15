"""Rate limiting — in-memory sliding window per client IP + bucket.

Deliberately simple and dependency-free. It protects a single API instance
against brute force and abuse; for horizontal scaling swap the in-memory
store for Redis (same interface). 429 responses carry ``Retry-After``.
"""

import threading
import time
from collections import defaultdict, deque
from functools import wraps

from flask import jsonify, request

_lock = threading.Lock()
_hits: dict[str, deque] = defaultdict(deque)


def _client_ip() -> str:
    # Vercel/Flask: the first X-Forwarded-For entry is the client.
    forwarded = request.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr or "unknown"


def allow_request(bucket: str, limit: int, window_seconds: int) -> bool:
    key = f"{_client_ip()}:{bucket}"
    now = time.monotonic()
    with _lock:
        hits = _hits[key]
        while hits and hits[0] <= now - window_seconds:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        return True


def rate_limit(bucket: str, limit: int, window_seconds: int = 60):
    """Route decorator: allow ``limit`` requests per ``window_seconds``.

    Limits can be overridden per-app via config ``RATE_LIMITS = {bucket: (limit, window)}``
    (used by the test suite).
    """

    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            from flask import current_app

            eff_limit, eff_window = current_app.config.get("RATE_LIMITS", {}).get(
                bucket, (limit, window_seconds)
            )
            if not allow_request(bucket, eff_limit, eff_window):
                response = jsonify(
                    error={"code": "rate_limited", "message": "Too many requests. Slow down."}
                )
                response.status_code = 429
                response.headers["Retry-After"] = str(eff_window)
                return response
            return view(*args, **kwargs)

        return wrapped

    return decorator


def reset_state():
    """Test hook: clear all windows."""
    with _lock:
        _hits.clear()
