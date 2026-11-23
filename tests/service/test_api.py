from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from hs_discover_api.config import Settings
from hs_discover_api.main import create_app


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html>spa</html>")
    (tmp_path / "assets" / "app.js").write_text("console.log('app')")
    (tmp_path.parent / "secret.txt").write_text("secret")
    return tmp_path


def make_client(static_dir: Path | None = None) -> TestClient:
    settings = Settings(app_name="Test App", static_dir=static_dir)
    return TestClient(create_app(settings))


def test_healthz() -> None:
    response = make_client().get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_config_json_contains_only_public_config() -> None:
    response = make_client().get("/config.json")
    assert response.status_code == 200
    assert response.json() == {"appName": "Test App"}


def test_hello() -> None:
    response = make_client().get("/api/hello")
    assert response.status_code == 200
    assert response.json() == {"message": "hello", "appName": "Test App"}


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_non_get_methods_are_rejected(method: str) -> None:
    response = getattr(make_client(), method)("/api/hello")
    assert response.status_code == 405


def test_unknown_api_path_is_404_without_static_files() -> None:
    assert make_client().get("/api/nope").status_code == 404


def test_unknown_api_path_is_404_with_static_files(static_dir: Path) -> None:
    client = make_client(static_dir)
    assert client.get("/api/nope").status_code == 404
    assert client.get("/api").status_code == 404


@pytest.mark.parametrize("path", ["/", "/search/", "/resource/abc123"])
def test_spa_routes_fall_back_to_index_html(static_dir: Path, path: str) -> None:
    response = make_client(static_dir).get(path)
    assert response.status_code == 200
    assert "spa" in response.text


def test_static_assets_are_served(static_dir: Path) -> None:
    response = make_client(static_dir).get("/assets/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_static_files_outside_static_dir_are_not_served(static_dir: Path) -> None:
    response = make_client(static_dir).get("/%2e%2e/secret.txt")
    assert "secret" not in response.text


def test_no_spa_routes_without_static_files() -> None:
    assert make_client().get("/search/").status_code == 404
