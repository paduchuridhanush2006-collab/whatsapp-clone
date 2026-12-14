"""Vercel Python Function entrypoint.

Vercel's Python runtime auto-detects a top-level ``app`` variable in
``server.py`` at the project root and serves it as a WSGI application (Flask
is a supported framework). Keep this file minimal — the real app lives in
the ``app`` package.
"""

from app import create_app

app = create_app()
