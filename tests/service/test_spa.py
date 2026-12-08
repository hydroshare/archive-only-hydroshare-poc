from pathlib import Path

import pytest
from conftest import MockDiscovery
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


@pytest.fixture
def client(static_dir: Path, discovery: MockDiscovery) -> TestClient:
    return TestClient(create_app(Settings(app_name="Test App", static_dir=static_dir), discovery))


@pytest.mark.parametrize("path", ["/", "/search/", "/resource/abc123"])
def test_frontend_routes_fall_back_to_index_html(client: TestClient, path: str) -> None:
    response = client.get(path)
    assert response.status_code == 200
    assert "spa" in response.text


def test_real_files_are_served_as_is(client: TestClient) -> None:
    response = client.get("/assets/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_unknown_api_paths_are_404_not_index_html(client: TestClient) -> None:
    assert client.get("/api/nope").status_code == 404
    assert client.get("/api").status_code == 404


def test_api_routes_take_priority_over_the_fallback(client: TestClient) -> None:
    assert client.get("/api/search").json() == []
    assert client.get("/api/typeahead", params={"term": "x"}).json() == []
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/ready").json() == {"status": "ok"}
    assert client.get("/api/openapi.json").status_code == 200
    assert client.get("/api/docs").status_code == 200
    assert client.get("/config.json").json() == {"appName": "Test App"}


def test_files_outside_the_static_dir_are_not_served(client: TestClient) -> None:
    response = client.get("/%2e%2e/secret.txt")
    assert "secret" not in response.text


def test_non_get_methods_are_rejected(client: TestClient) -> None:
    assert client.post("/search/").status_code == 405


def test_create_app_requires_static_dir(discovery: MockDiscovery) -> None:
    with pytest.raises(ValueError, match="STATIC_DIR"):
        create_app(Settings(static_dir=None), discovery)


def test_create_app_requires_atlas_connection_url(static_dir: Path) -> None:
    with pytest.raises(ValueError, match="ATLAS_CONNECTION_URL"):
        create_app(Settings(static_dir=static_dir))


def test_api_only_app_does_not_serve_the_spa(static_dir: Path, discovery: MockDiscovery) -> None:
    settings = Settings(app_name="Test App", static_dir=static_dir)
    client = TestClient(create_api_only_app(settings, discovery))
    assert client.get("/api/search").status_code == 200
    assert client.get("/search/").status_code == 404


def test_api_only_app_requires_atlas_connection_url() -> None:
    with pytest.raises(ValueError, match="ATLAS_CONNECTION_URL"):
        create_api_only_app(Settings())


def test_missing_index_html_fails_at_startup(tmp_path: Path, discovery: MockDiscovery) -> None:
    with pytest.raises(FileNotFoundError):
        create_app(Settings(static_dir=tmp_path), discovery)
