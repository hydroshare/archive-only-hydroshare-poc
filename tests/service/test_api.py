import pytest
from fastapi.testclient import TestClient

from hs_discover_api.api import create_api_app
from hs_discover_api.config import Settings


def make_client() -> TestClient:
    return TestClient(create_api_app(Settings(app_name="Test App")))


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


def test_unknown_path_is_404() -> None:
    client = make_client()
    assert client.get("/api/nope").status_code == 404
    assert client.get("/search/").status_code == 404
