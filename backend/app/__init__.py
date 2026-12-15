"""Cipher API — Flask application factory.

The API is deliberately stateless: it verifies Supabase-issued JWTs (Phase 5)
and mediates access to Supabase PostgreSQL with the caller's identity, so RLS
enforces authorization server-side. It never receives plaintext messages or
private encryption keys — message payloads are end-to-end encrypted on the
clients (Phase 6) and the server only ever stores/forwards ciphertext.
"""

import logging

from flask import Flask, jsonify

from app.config.settings import get_config
from app.middleware.security import register_security_middleware
from app.services.db import Database, StoreError
from app.services.validation import ValidationError


def create_app(config_object=None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_object(config_object or get_config())

    _configure_logging(app)
    register_security_middleware(app)
    app.extensions["db"] = Database(app.config.get("DATABASE_URL", ""))

    from app.routes.conversations import conversations_bp
    from app.routes.health import health_bp
    from app.routes.keys import keys_bp
    from app.routes.messages import messages_bp
    from app.routes.receipts import receipts_bp
    from app.routes.users import users_bp

    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(conversations_bp, url_prefix="/api")
    app.register_blueprint(messages_bp, url_prefix="/api")
    app.register_blueprint(receipts_bp, url_prefix="/api")
    app.register_blueprint(users_bp, url_prefix="/api")
    app.register_blueprint(keys_bp, url_prefix="/api")

    _register_error_handlers(app)
    return app


def _configure_logging(app: Flask) -> None:
    """Basic structured-ish logging. Never log secrets, tokens or ciphertext."""
    level = logging.DEBUG if app.debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def _register_error_handlers(app: Flask) -> None:
    """Uniform JSON error responses that never leak internals."""

    def _error(code: str, message: str, status: int):
        return jsonify(error={"code": code, "message": message}), status

    @app.errorhandler(ValidationError)
    def validation_error(err):
        return (
            jsonify(
                error={"code": "validation_error", "message": err.message, "field": err.field}
            ),
            422,
        )

    @app.errorhandler(StoreError)
    def store_error(err):
        if "not configured" in str(err):
            return _error("service_unconfigured", "The database is not configured.", 503)
        if "row-level security" in str(err).lower():
            return _error("forbidden", "You do not have access to this resource.", 403)
        app.logger.warning("database error: %s", err)
        return _error("database_error", "The database could not serve the request.", 503)

    @app.errorhandler(413)
    def too_large(err):
        return _error("payload_too_large", "Request body is too large.", 413)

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
