"""Local development server.

Usage (from backend/):
    python run.py
Serves the API on http://127.0.0.1:5001 (Vite proxies /api there in dev).
"""

import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5001"))
    app.run(host="127.0.0.1", port=port, debug=True)
