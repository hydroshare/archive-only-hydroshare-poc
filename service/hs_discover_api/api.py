"""The API endpoints. Only GET routes are defined (read-only service)."""

from fastapi import FastAPI

from hs_discover_api.config import Settings


def create_api_app(settings: Settings) -> FastAPI:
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

    return app
