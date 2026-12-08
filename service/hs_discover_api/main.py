"""Entry points. Run one with uvicorn --factory:

- create_app is the deployed service: the API and the SPA. STATIC_DIR is required.
- create_api_only_app is the API alone, for local development with the Vite server.

Both need ATLAS_CONNECTION_URL, unless a Discovery is passed in (the tests do this).
"""

import logging

from fastapi import FastAPI

from hs_discover_api.api import create_api_app
from hs_discover_api.config import Settings
from hs_discover_api.mongo import Discovery, MongoDiscovery
from hs_discover_api.spa import add_spa


def create_api_only_app(
    settings: Settings | None = None, discovery: Discovery | None = None
) -> FastAPI:
    settings = settings or Settings()
    logging.basicConfig(level=settings.log_level.upper())
    return create_api_app(settings, discovery or MongoDiscovery.from_settings(settings))


def create_app(settings: Settings | None = None, discovery: Discovery | None = None) -> FastAPI:
    settings = settings or Settings()
    if settings.static_dir is None:
        raise ValueError("STATIC_DIR must be set to the directory with the built SPA")
    app = create_api_only_app(settings, discovery)
    add_spa(app, settings.static_dir)
    return app
