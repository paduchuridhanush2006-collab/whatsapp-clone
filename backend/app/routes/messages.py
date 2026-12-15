"""Message endpoints.

    GET    /api/conversations/<id>/messages   recent messages (newest first, paginated)
    POST   /api/conversations/<id>/messages   send {ciphertext, client_message_id?}
    DELETE /api/messages/<id>                 delete my own message

The API treats ``ciphertext`` as an opaque envelope: validated for size and
charset, stored and returned untouched. The server cannot read message
contents — clients encrypt and decrypt locally (Phase 6).
"""

from flask import Blueprint, current_app, jsonify, request

from app.middleware.rate_limit import rate_limit
from app.services.auth import require_auth
from app.services.db import Database
from app.services.validation import (
    ValidationError,
    as_ciphertext,
    as_client_message_id,
    as_limit,
    as_nonempty_dict,
    as_uuid,
)

messages_bp = Blueprint("messages", __name__)


def _db() -> Database:
    return current_app.extensions["db"]


@messages_bp.get("/conversations/<conversation_id>/messages")
@rate_limit("read", limit=120)
@require_auth
def list_messages(conversation_id):
    conversation_id = as_uuid(conversation_id, "conversation_id")
    limit = as_limit(request.args.get("limit"))
    before = request.args.get("before")
    messages = _db().list_messages(
        {"sub": _uid(), "role": "authenticated"},
        conversation_id,
        limit,
        before,
    )
    return jsonify(messages=messages)


@messages_bp.post("/conversations/<conversation_id>/messages")
@rate_limit("write", limit=60)
@require_auth
def send_message(conversation_id):
    conversation_id = as_uuid(conversation_id, "conversation_id")
    payload = as_nonempty_dict(request.get_json(silent=True) or {})
    ciphertext = as_ciphertext(payload.get("ciphertext"))
    client_message_id = as_client_message_id(payload.get("client_message_id"))
    message = _db().send_message(
        {"sub": _uid(), "role": "authenticated"},
        conversation_id,
        ciphertext,
        client_message_id,
    )
    return jsonify(message=message), 201


@messages_bp.delete("/messages/<message_id>")
@rate_limit("write", limit=30)
@require_auth
def delete_message(message_id):
    message_id = as_uuid(message_id, "message_id")
    deleted = _db().delete_message({"sub": _uid(), "role": "authenticated"}, message_id)
    if not deleted:
        return jsonify(error={"code": "not_found", "message": "Message not found."}), 404
    return jsonify(deleted=True)


def _uid() -> str:
    from app.services.auth import current_user_id

    return current_user_id()
