"""Conversation endpoints.

    GET    /api/conversations            list my conversations (peer, unread, last message)
    POST   /api/conversations            start/reuse a 1:1 conversation {peer_id}
    DELETE /api/conversations/<conv_id>  leave (last member leaving deletes it)

Every handler relies on RLS for authorization: ids are passed through
validated but untrusted — the database decides what the caller may touch.
"""

from flask import Blueprint, current_app, jsonify, request

from app.middleware.rate_limit import rate_limit
from app.services.auth import current_user_id, require_auth
from app.services.db import Database, StoreError
from app.services.validation import ValidationError, as_nonempty_dict, as_uuid

conversations_bp = Blueprint("conversations", __name__)


def _db() -> Database:
    return current_app.extensions["db"]


@conversations_bp.get("/conversations")
@rate_limit("read", limit=120)
@require_auth
def list_conversations():
    try:
        return jsonify(conversations=_db().list_conversations(request_claims()))
    except StoreError:
        return _unconfigured()


@conversations_bp.post("/conversations")
@rate_limit("write", limit=30)
@require_auth
def create_conversation():
    payload = as_nonempty_dict(request.get_json(silent=True) or {})
    peer_id = as_uuid(payload.get("peer_id"), "peer_id")
    if peer_id == current_user_id():
        raise ValidationError("peer_id", "cannot start a conversation with yourself")
    try:
        conversation_id = _db().create_direct_conversation(request_claims(), peer_id)
    except StoreError:
        return _unconfigured()
    return jsonify(conversation={"id": conversation_id, "peer_id": peer_id}), 201


@conversations_bp.delete("/conversations/<conversation_id>")
@rate_limit("write", limit=30)
@require_auth
def leave_conversation(conversation_id):
    conversation_id = as_uuid(conversation_id, "conversation_id")
    try:
        left = _db().leave_conversation(request_claims(), conversation_id)
    except StoreError:
        return _unconfigured()
    if not left:
        return jsonify(error={"code": "not_found", "message": "Conversation not found."}), 404
    return jsonify(left=True)


def request_claims() -> dict:
    from flask import g

    return dict(g.claims)


def _unconfigured():
    return (
        jsonify(
            error={
                "code": "service_unconfigured",
                "message": "The database is not configured for this deployment.",
            }
        ),
        503,
    )
