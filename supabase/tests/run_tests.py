#!/usr/bin/env python3
"""Run the Cipher schema + RLS test suite against PostgreSQL.

Usage:
  python run_tests.py                        # spins up a disposable local
                                             # PostgreSQL via `pgserver` (pip)
  python run_tests.py "$DATABASE_URL"        # or any Postgres/Supabase DB

The suite applies tests/auth_shim.sql (local stand-in for Supabase Auth),
then supabase/schema.sql, then tests/rls_test.sql. Every assertion raises on
failure and prints "PASS:" per assertion on success.

NOT for production databases: the test script creates demo users and rows.
"""
from __future__ import annotations

import pathlib
import sys
import tempfile

import psycopg

SUPABASE_DIR = pathlib.Path(__file__).resolve().parent.parent
FILES = [
    "tests/auth_shim.sql",
    "schema.sql",
    "tests/rls_test.sql",
]


def main() -> int:
    dsn = sys.argv[1] if len(sys.argv) > 1 else None

    server = None
    if dsn is None:
        try:
            import pgserver
        except ImportError:
            print(
                "pgserver is not installed. Either:\n"
                "  pip install pgserver psycopg[binary]\n"
                "or pass a connection string:\n"
                "  python run_tests.py postgresql://user:pass@host:5432/db",
                file=sys.stderr,
            )
            return 2
        datadir = tempfile.mkdtemp(prefix="cipher-pg-")
        server = pgserver.get_server(datadir)
        dsn = server.get_uri()
        print(f"[run_tests] disposable PostgreSQL started at {dsn}")

    try:
        with psycopg.connect(dsn, autocommit=True) as conn:
            conn.add_notice_handler(
                lambda diag: print(f"  {diag.message_primary or diag.message_secondary or ''}")
            )
            for rel in FILES:
                path = SUPABASE_DIR / rel
                print(f"[run_tests] applying {rel} …")
                conn.execute(path.read_text())
        print("[run_tests] ALL TESTS PASSED ✅")
        return 0
    except psycopg.Error as exc:
        print(f"\n[run_tests] FAILED ❌\n{exc}", file=sys.stderr)
        return 1
    finally:
        if server is not None:
            server.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
