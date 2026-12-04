from pathlib import Path

import pytest
from pydantic import SecretStr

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


def test_atlas_and_search_defaults() -> None:
    settings = Settings()
    assert settings.atlas_connection_url is None
    assert settings.atlas_db_name == "hydroshare"
    assert settings.atlas_collection == "discovery"
    assert settings.atlas_search_index == "fuzzy_search"
    assert settings.search_relevance_score_threshold == 0.3
    assert settings.search_fuzzy_min_term_length == 10
    assert settings.search_boost_name == 5
    assert settings.search_boost_phrase_name == 15
    assert settings.search_boost_contributor_name_filter == 4
    assert settings.search_boost_date_published == 10
    assert settings.docs_enabled is True


def test_atlas_and_search_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ATLAS_CONNECTION_URL", "mongodb://u:p@host/")
    monkeypatch.setenv("ATLAS_DB_NAME", "beta")
    monkeypatch.setenv("SEARCH_BOOST_NAME", "7")
    monkeypatch.setenv("SEARCH_RELEVANCE_SCORE_THRESHOLD", "0.5")
    monkeypatch.setenv("DOCS_ENABLED", "false")
    settings = Settings()
    assert settings.atlas_connection_url is not None
    assert settings.atlas_connection_url.get_secret_value() == "mongodb://u:p@host/"
    assert settings.atlas_db_name == "beta"
    assert settings.search_boost_name == 7
    assert settings.search_relevance_score_threshold == 0.5
    assert settings.docs_enabled is False


def test_connection_url_is_masked_in_repr() -> None:
    settings = Settings(atlas_connection_url=SecretStr("mongodb://u:secret@host/"))
    assert "secret" not in repr(settings)


def test_public_config_has_only_public_fields() -> None:
    assert Settings(app_name="X").public_config() == {"appName": "X"}


def test_public_config_excludes_atlas_and_search_settings() -> None:
    settings = Settings(atlas_connection_url=SecretStr("mongodb://u:secret@host/"))
    assert "secret" not in str(settings.public_config())
    assert set(settings.public_config()) == {"appName"}
