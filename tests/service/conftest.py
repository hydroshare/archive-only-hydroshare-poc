from pathlib import Path
from typing import Any

import pytest

from hs_discover_api.config import Settings


class MockDiscovery:
    """Stands in for the discovery collection. Records each pipeline and returns canned results."""

    def __init__(self) -> None:
        self.pipelines: list[list[dict[str, Any]]] = []
        self.result: list[dict[str, Any]] = []

    def aggregate(self, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
        self.pipelines.append(pipeline)
        return self.result


@pytest.fixture
def discovery() -> MockDiscovery:
    return MockDiscovery()


@pytest.fixture(autouse=True)
def isolated_environment(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep a developer's local .env and environment variables out of the tests."""
    monkeypatch.chdir(tmp_path)
    for field in Settings.model_fields:
        monkeypatch.delenv(field.upper(), raising=False)
