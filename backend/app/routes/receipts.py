"""Receipt endpoints.

    POST /api/messages/<id>/receipts   mark a message {status: delivered|read}

Receipts are only accepted from the message's RECIPIENT (not the sender) and
the database enforces monotonic progression delivered → read. RLS blocks
both forgery attempts.
"""

from flask import Blueprint, current_app, jsonify, request

from app.middleware.rate_limit import rate_limit
from app.services.auth import current_user_id, require_auth
from app.services.db import Database, StoreError
from app.services.validation import (
    ValidationError,
    as_nonempty_dict,
    as_receipt_status,
    as_uuid,
)

receipts_bp = Blueprint("receipts", __name__)


def _db() -> Database:
    return current_app.extensions["db"]


@receipts_bp.post("/messages/<message_id>/receipts")
@rate_limit("write", limit=120)
@require_auth
def upsert_receipt(message_id):
    message_id = as_uuid(message_id, "message_id")
    payload = as_nonempty_dict(request.get_json(silent=True) or {})
    status = as_receipt_status(payload.get("status"))
    claims = {"sub": current_user_id(), "role": "authenticated"}
    sender_id = _db().get_message_sender(claims, message_id)
    if sender_id is None:
        return jsonify(error={"code": "not_found", "message": "Message not found."}), 404
    if sender_id == claims["sub"]:
        # Receipts describe the recipient's view — senders cannot produce them.
        raise ValidationError("status", "the sender cannot receipt their own message")
    try:
        receipt = _db().upsert_receipt(claims, message_id, status)
    except StoreError as exc:
        # The monotonic receipt trigger raises on downgrades (read → delivered).
        if "regress" in str(exc).lower():
            raise ValidationError("status", "receipts cannot be downgraded") from exc
        raise
    return jsonify(receipt=receipt), 201
