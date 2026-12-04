"""Serving the built SPA (history-mode routing) from the same service as the API.

Requests for real files (assets, favicon) get the file. Any other GET path is a frontend route, so
it gets index.html and the browser router takes over. Paths under /api are never frontend routes.

This is the part a bucket behind a load balancer would replace later (see the tech design).
"""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse


def add_spa(app: FastAPI, static_dir: Path) -> None:
    """Add the SPA catch-all route. Register it after the API routes, which take priority."""
    root = static_dir.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise FileNotFoundError(f"No index.html in the SPA directory: {root}")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404)
        candidate = (root / path).resolve()
        if candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate)
        return FileResponse(index)
