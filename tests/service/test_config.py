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
    settings = Settings(atlas_connection_url=SecretStr("mongodb://u:p4ssw0rd@host/"))
    assert "p4ssw0rd" not in repr(settings)


def test_public_config_has_only_public_fields() -> None:
    assert Settings(app_name="X").public_config() == {"appName": "X"}


def test_storage_defaults() -> None:
    settings = Settings()
    assert settings.storage_endpoint_url == "https://storage.googleapis.com"
    assert settings.storage_bucket_resource is None
    assert settings.storage_bucket_published is None
    assert settings.storage_access_key_id is None
    assert settings.storage_secret_access_key is None


def _storage_settings(**overrides: str) -> Settings:
    values = {
        "storage_bucket_resource": "res-bucket",
        "storage_bucket_published": "pub-bucket",
        "storage_access_key_id": "GOOG1EKEY",
        "storage_secret_access_key": "s3cr3t",
    }
    values.update(overrides)
    return Settings(**values)  # type: ignore[arg-type]


def test_public_config_includes_storage_when_all_settings_are_set() -> None:
    assert _storage_settings().public_config() == {
        "appName": "Slim HydroShare",
        "storage": {
            "endpointUrl": "https://storage.googleapis.com",
            "bucketResource": "res-bucket",
            "bucketPublished": "pub-bucket",
            "accessKeyId": "GOOG1EKEY",
            "secretAccessKey": "s3cr3t",
        },
    }


@pytest.mark.parametrize(
    "missing",
    [
        "storage_bucket_resource",
        "storage_bucket_published",
        "storage_access_key_id",
        "storage_secret_access_key",
    ],
)
def test_public_config_omits_storage_when_a_setting_is_missing(missing: str) -> None:
    settings = _storage_settings(**{missing: ""})
    assert "storage" not in settings.public_config()


def test_storage_secret_is_masked_in_repr() -> None:
    assert "s3cr3t" not in repr(_storage_settings())


def test_storage_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("STORAGE_ENDPOINT_URL", "http://localhost:9000")
    monkeypatch.setenv("STORAGE_BUCKET_RESOURCE", "r")
    monkeypatch.setenv("STORAGE_BUCKET_PUBLISHED", "p")
    monkeypatch.setenv("STORAGE_ACCESS_KEY_ID", "id")
    monkeypatch.setenv("STORAGE_SECRET_ACCESS_KEY", "secret")
    storage = Settings().public_config()["storage"]
    assert storage["endpointUrl"] == "http://localhost:9000"
    assert storage["bucketResource"] == "r"
    assert storage["bucketPublished"] == "p"


def test_public_config_excludes_atlas_and_search_settings() -> None:
    settings = Settings(atlas_connection_url=SecretStr("mongodb://u:secret@host/"))
    assert "secret" not in str(settings.public_config())
    assert set(settings.public_config()) == {"appName"}
