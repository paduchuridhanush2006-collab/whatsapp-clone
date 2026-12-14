"""Strict input validation.

Everything that crosses the API boundary is validated here BEFORE touching the
database. Validation failures raise ValidationError (mapped to 422). All
database access is parameterized — validated or not, values never become SQL.
"""

import re
import uuid

UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,32}$")

MAX_DISPLAY_NAME = 60
MAX_ABOUT = 160
MAX_CIPHERTEXT = 8192  # matches the DB CHECK constraint
MAX_CLIENT_MESSAGE_ID = 64
MAX_SEARCH_QUERY = 64
RECEIPT_STATUSES = ("delivered", "read")
# Base64 / base64url envelope charset produced by the Phase 6 client encoder.
CIPHERTEXT_RE = re.compile(r"^[A-Za-z0-9_+/=\-]{1,8192}$")


class ValidationError(Exception):
    """Raised for invalid client input (mapped to 422)."""

    def __init__(self, field: str, message: str):
        super().__init__(f"{field}: {message}")
        self.field = field
        self.message = message


def as_uuid(value, field: str) -> str:
    if not isinstance(value, str) or not UUID_RE.match(value):
        raise ValidationError(field, "must be a UUID")
    return str(uuid.UUID(value))


def as_nonempty_dict(payload, field: str = "body") -> dict:
    if not isinstance(payload, dict):
        raise ValidationError(field, "must be a JSON object")
    return payload


def as_display_name(value) -> str:
    if not isinstance(value, str):
        raise ValidationError("display_name", "must be a string")
    value = value.strip()
    if len(value) > MAX_DISPLAY_NAME:
        raise ValidationError("display_name", f"must be at most {MAX_DISPLAY_NAME} characters")
    return value


def as_about(value) -> str:
    if not isinstance(value, str):
        raise ValidationError("about", "must be a string")
    value = value.strip()
    if len(value) > MAX_ABOUT:
        raise ValidationError("about", f"must be at most {MAX_ABOUT} characters")
    return value


def as_ciphertext(value) -> str:
    """Validate an opaque ciphertext envelope.

    The API treats this as an unreadable byte string: it checks type/length/
    charset for abuse resistance and stores it untouched. It is never parsed,
    decrypted or logged — the server cannot read message contents by design.
    """
    if not isinstance(value, str):
        raise ValidationError("ciphertext", "must be a string")
    if not 1 <= len(value) <= MAX_CIPHERTEXT:
        raise ValidationError("ciphertext", f"must be 1..{MAX_CIPHERTEXT} characters")
    if not CIPHERTEXT_RE.match(value):
        raise ValidationError("ciphertext", "must be a base64 envelope")
    return value


def as_client_message_id(value):
    if value is None:
        return None
    return as_uuid(value, "client_message_id")


def as_receipt_status(value) -> str:
    if value not in RECEIPT_STATUSES:
        raise ValidationError("status", "must be 'delivered' or 'read'")
    return value


def as_search_query(value) -> str:
    if not isinstance(value, str):
        raise ValidationError("q", "must be a string")
    value = value.strip()
    if not 1 <= len(value) <= MAX_SEARCH_QUERY:
        raise ValidationError("q", f"must be 1..{MAX_SEARCH_QUERY} characters")
    return value


def as_limit(value, default: int = 50, maximum: int = 100) -> int:
    if value is None:
        return default
    try:
        limit = int(value)
    except (TypeError, ValueError):
        raise ValidationError("limit", "must be an integer")
    if not 1 <= limit <= maximum:
        raise ValidationError("limit", f"must be 1..{maximum}")
    return limit
