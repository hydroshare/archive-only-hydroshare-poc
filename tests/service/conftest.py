from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def isolated_environment(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep a developer's local .env and APP_NAME out of the tests."""
    monkeypatch.chdir(tmp_path)
    for name in ("APP_NAME", "PORT", "LOG_LEVEL", "STATIC_DIR"):
        monkeypatch.delenv(name, raising=False)
