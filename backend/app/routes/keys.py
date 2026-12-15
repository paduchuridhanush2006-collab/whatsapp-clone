"""Public key & key-backup endpoints (Phase 6).

    PUT  /api/me/keys           publish my PUBLIC key material (append-only)
    GET  /api/users/<id>/keys   fetch a peer's current public keys
    PUT  /api/me/backup         store my passphrase-wrapped key backup
    GET  /api/me/backup         fetch my wrapped backup

Private keys NEVER reach these endpoints — only base64 public key material
and a client-side-sealed (AES-256-GCM) backup blob the server cannot open.
The database tables enforce both facts (CHECK constraints + owner-only RLS).
"""

import json

from flask import Blueprint, current_app, jsonify, request

from app.middleware.rate_limit import rate_limit
from app.services.auth import current_user_id, require_auth
from app.services.db import Database
from app.services.validation import ValidationError, as_nonempty_dict, as_uuid

keys_bp = Blueprint("keys", __name__)

BASE64_FIELDS = ("identity_key", "signed_prekey", "signed_prekey_signature")
KDFS = ("argon2id", "pbkdf2-sha256")
MAX_BLOB = 4096


def _db() -> Database:
    return current_app.extensions["db"]


def _claims():
    return {"sub": current_user_id(), "role": "authenticated"}


def _as_key_material(value, field: str) -> str:
    if not isinstance(value, str) or not 40 <= len(value) <= 512:
        raise ValidationError(field, "must be 40..512 characters of base64")
    return value


@keys_bp.put("/me/keys")
@rate_limit("write", limit=30)
@require_auth
def publish_keys():
    payload = as_nonempty_dict(request.get_json(silent=True) or {})
    fields = {name: _as_key_material(payload.get(name), name) for name in BASE64_FIELDS}
    signed_prekey_id = payload.get("signed_prekey_id")
    if not isinstance(signed_prekey_id, int) or signed_prekey_id < 1:
        raise ValidationError("signed_prekey_id", "must be a positive integer")
    row = _db().publish_keys(_claims(), fields, signed_prekey_id)
    return jsonify(keys=row), 201


@keys_bp.get("/users/<user_id>/keys")
@rate_limit("read", limit=120)
@require_auth
def user_keys(user_id):
    user_id = as_uuid(user_id, "user_id")
    row = _db().get_latest_keys(_claims(), user_id)
    if row is None:
        return jsonify(error={"code": "not_found", "message": "No published keys."}), 404
    return jsonify(keys=row)


@keys_bp.put("/me/backup")
@rate_limit("write", limit=10)
@require_auth
def put_backup():
    payload = as_nonempty_dict(request.get_json(silent=True) or {})
    blob = payload.get("wrapped_key_ciphertext")
    if not isinstance(blob, str) or not 32 <= len(blob) <= MAX_BLOB:
        raise ValidationError("wrapped_key_ciphertext", f"must be 32..{MAX_BLOB} characters")
    kdf = payload.get("kdf")
    if kdf not in KDFS:
        raise ValidationError("kdf", f"must be one of {KDFS}")
    kdf_params = payload.get("kdf_params")
    if not isinstance(kdf_params, dict):
        raise ValidationError("kdf_params", "must be an object")
    row = _db().put_backup(_claims(), blob, kdf, json.dumps(kdf_params))
    return jsonify(backup=row), 200


@keys_bp.get("/me/backup")
@rate_limit("read", limit=30)
@require_auth
def get_backup():
    row = _db().get_backup(_claims())
    if row is None:
        return jsonify(error={"code": "not_found", "message": "No backup stored."}), 404
    return jsonify(backup=row)
