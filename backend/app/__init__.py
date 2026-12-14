"""Cipher API — Flask application factory.

The API is deliberately stateless: it verifies Supabase-issued JWTs (Phase 4+)
and mediates access to Supabase. It never receives plaintext messages or
private encryption keys — message payloads are end-to-end encrypted on the
clients (Phase 6) and the server only ever stores/forwards ciphertext.
"""

import logging
import os

from flask import Flask, jsonify

from app.config.settings import get_config
from app.middleware.security import register_security_middleware


def create_app(config_object=None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_object(config_object or get_config())

    _configure_logging(app)
    register_security_middleware(app)

    from app.routes.health import health_bp

    app.register_blueprint(health_bp, url_prefix="/api")

    _register_error_handlers(app)
    return app


def _configure_logging(app: Flask) -> None:
    """Basic structured-ish logging. Never log secrets or token values."""
    level = logging.DEBUG if app.debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def _register_error_handlers(app: Flask) -> None:
    """Uniform JSON error responses that never leak internals."""

    def _error(code: str, message: str, status: int):
        return jsonify(error={"code": code, "message": message}), status

    @app.errorhandler(400)
    def bad_request(err):
        return _error("bad_request", "The request could not be understood.", 400)

    @app.errorhandler(404)
    def not_found(err):
        return _error("not_found", "Resource not found.", 404)

    @app.errorhandler(405)
    def method_not_allowed(err):
        return _error("method_not_allowed", "Method not allowed.", 405)

    @app.errorhandler(500)
    def internal_error(err):
        # Log the real exception server-side only; return a generic message.
        app.logger.exception("Unhandled server error")
        return _error("internal_error", "An unexpected error occurred.", 500)
