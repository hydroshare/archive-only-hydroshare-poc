"""FastAPI application: API, /config.json, health check and the SPA static files.

Only GET routes are defined (read-only service).
"""

import logging

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

from hs_discover_api.config import Settings


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    logging.basicConfig(level=settings.log_level.upper())

    app = FastAPI(title="Slim HydroShare", docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/healthz")
    def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/config.json")
    def config() -> dict[str, str]:
        return settings.public_config()

    @app.get("/api/hello")
    def hello() -> dict[str, str]:
        return {"message": "hello", "appName": settings.app_name}

    static_dir = settings.static_dir.resolve() if settings.static_dir else None
    if static_dir is not None and (static_dir / "index.html").is_file():

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str) -> FileResponse:
            # Unknown API paths are errors, not frontend routes.
            if path == "api" or path.startswith("api/"):
                raise HTTPException(status_code=404)
            candidate = (static_dir / path).resolve()
            if candidate.is_file() and candidate.is_relative_to(static_dir):
                return FileResponse(candidate)
            return FileResponse(static_dir / "index.html")

    return app


app = create_app()
