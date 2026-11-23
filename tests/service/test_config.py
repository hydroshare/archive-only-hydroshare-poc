from pathlib import Path

import pytest

from hs_discover_api.config import Settings


def test_defaults() -> None:
    settings = Settings()
    assert settings.app_name == "Slim HydroShare"
    assert settings.port == 8080
    assert settings.static_dir is None


def test_app_name_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_NAME", "Test App")
    assert Settings().app_name == "Test App"


def test_static_dir_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("STATIC_DIR", "/app/static")
    assert Settings().static_dir == Path("/app/static")


def test_public_config_has_only_public_fields() -> None:
    assert Settings(app_name="X").public_config() == {"appName": "X"}
