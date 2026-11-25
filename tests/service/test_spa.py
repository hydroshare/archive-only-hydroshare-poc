from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from hs_discover_api.config import Settings
from hs_discover_api.main import create_api_only_app, create_app


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    spa_dir = tmp_path / "spa"
    (spa_dir / "assets").mkdir(parents=True)
    (spa_dir / "index.html").write_text("<html>spa</html>")
    (spa_dir / "assets" / "app.js").write_text("console.log('app')")
    (tmp_path / "secret.txt").write_text("secret")
    return spa_dir


def make_client(static_dir: Path) -> TestClient:
    return TestClient(create_app(Settings(app_name="Test App", static_dir=static_dir)))


@pytest.mark.parametrize("path", ["/", "/search/", "/resource/abc123"])
def test_frontend_routes_fall_back_to_index_html(static_dir: Path, path: str) -> None:
    response = make_client(static_dir).get(path)
    assert response.status_code == 200
    assert "spa" in response.text


def test_real_files_are_served_as_is(static_dir: Path) -> None:
    response = make_client(static_dir).get("/assets/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_unknown_api_paths_are_404_not_index_html(static_dir: Path) -> None:
    client = make_client(static_dir)
    assert client.get("/api/nope").status_code == 404
    assert client.get("/api").status_code == 404


def test_api_routes_take_priority_over_the_fallback(static_dir: Path) -> None:
    client = make_client(static_dir)
    assert client.get("/api/hello").json() == {"message": "hello", "appName": "Test App"}
    assert client.get("/healthz").json() == {"status": "ok"}
    assert client.get("/config.json").json() == {"appName": "Test App"}


def test_files_outside_the_static_dir_are_not_served(static_dir: Path) -> None:
    response = make_client(static_dir).get("/%2e%2e/secret.txt")
    assert "secret" not in response.text


def test_non_get_methods_are_rejected(static_dir: Path) -> None:
    assert make_client(static_dir).post("/search/").status_code == 405


def test_create_app_requires_static_dir() -> None:
    with pytest.raises(ValueError, match="STATIC_DIR"):
        create_app(Settings(static_dir=None))


def test_api_only_app_does_not_serve_the_spa(static_dir: Path) -> None:
    client = TestClient(create_api_only_app(Settings(app_name="Test App", static_dir=static_dir)))
    assert client.get("/api/hello").status_code == 200
    assert client.get("/search/").status_code == 404


def test_missing_index_html_fails_at_startup(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        create_app(Settings(static_dir=tmp_path))
