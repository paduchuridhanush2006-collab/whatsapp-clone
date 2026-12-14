"""Health/readiness endpoint — the one route that exists in Phase 1."""

from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health():
    """Report service liveness and build phase. Safe for unauthenticated use."""
    return jsonify(
        status="ok",
        service=current_app.config["APP_NAME"],
        version=current_app.config["APP_VERSION"],
        phase=current_app.config["BUILD_PHASE"],
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
