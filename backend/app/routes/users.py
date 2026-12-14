"""User/profile endpoints.

    GET   /api/me            my profile
    PATCH /api/me            update {display_name?, about?}
    GET   /api/users/search  find people by display name or username (?q=)

Search only exposes public profile data (as RLS defines it). Email addresses
are intentionally NOT searchable or returned.
"""

from flask import Blueprint, current_app, jsonify, request

from app.middleware.rate_limit import rate_limit
from app.services.auth import current_user_id, require_auth
from app.services.db import Database
from app.services.validation import (
    as_about,
    as_display_name,
    as_limit,
    as_search_query,
)

users_bp = Blueprint("users", __name__)


def _db() -> Database:
    return current_app.extensions["db"]


def _claims():
    return {"sub": current_user_id(), "role": "authenticated"}


@users_bp.get("/me")
@rate_limit("read", limit=120)
@require_auth
def get_me():
    return jsonify(user=_db().get_me(_claims()))


@users_bp.patch("/me")
@rate_limit("write", limit=30)
@require_auth
def update_me():
    payload = request.get_json(silent=True) or {}
    me = _db().get_me(_claims())
    display_name = as_display_name(payload.get("display_name", me["display_name"]))
    about = as_about(payload.get("about", me["about"]))
    return jsonify(user=_db().update_me(_claims(), display_name, about))


@users_bp.get("/users/search")
@rate_limit("read", limit=60)
@require_auth
def search_users():
    query = as_search_query(request.args.get("q"))
    limit = as_limit(request.args.get("limit"), default=20, maximum=50)
    return jsonify(users=_db().search_users(_claims(), query, limit))
