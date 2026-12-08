from typing import Any

import pytest
from pydantic import SecretStr

from hs_discover_api import mongo
from hs_discover_api.config import Settings
from hs_discover_api.mongo import MongoDiscovery


class FakeCollection:
    def __init__(self) -> None:
        self.pipelines: list[list[dict[str, Any]]] = []

    def aggregate(self, pipeline: list[dict[str, Any]]) -> Any:
        self.pipelines.append(pipeline)
        return iter([{"name": "a"}, {"name": "b"}])


class FakeDatabase:
    def __init__(self, client: "FakeClient", name: str) -> None:
        self.client = client
        self.name = name

    def __getitem__(self, collection_name: str) -> FakeCollection:
        key = (self.name, collection_name)
        return self.client.collections.setdefault(key, FakeCollection())


class FakeAdmin:
    def __init__(self) -> None:
        self.commands: list[str] = []
        self.error: Exception | None = None

    def command(self, name: str) -> dict[str, int]:
        self.commands.append(name)
        if self.error is not None:
            raise self.error
        return {"ok": 1}


class FakeClient:
    instances: list["FakeClient"] = []

    def __init__(self, url: str, **options: Any) -> None:
        self.url = url
        self.options = options
        self.admin = FakeAdmin()
        self.collections: dict[tuple[str, str], FakeCollection] = {}
        FakeClient.instances.append(self)

    def __getitem__(self, db_name: str) -> FakeDatabase:
        return FakeDatabase(self, db_name)


@pytest.fixture(autouse=True)
def fake_mongo_client(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeClient.instances = []
    monkeypatch.setattr(mongo, "MongoClient", FakeClient)


def test_from_settings_uses_the_configured_url_database_and_collection() -> None:
    settings = Settings(
        atlas_connection_url=SecretStr("mongodb://u:p@host/"),
        atlas_db_name="beta",
        atlas_collection="docs",
    )
    MongoDiscovery.from_settings(settings).aggregate([{"$limit": 1}])
    (client,) = FakeClient.instances
    assert client.url == "mongodb://u:p@host/"
    assert list(client.collections) == [("beta", "docs")]


def test_aggregate_returns_a_list_of_the_cursor_results() -> None:
    discovery = MongoDiscovery("mongodb://host/", "db", "coll")
    pipeline = [{"$limit": 2}]
    assert discovery.aggregate(pipeline) == [{"name": "a"}, {"name": "b"}]
    (client,) = FakeClient.instances
    assert client.collections[("db", "coll")].pipelines == [pipeline]


def test_from_settings_requires_the_connection_url() -> None:
    with pytest.raises(ValueError, match="ATLAS_CONNECTION_URL"):
        MongoDiscovery.from_settings(Settings())


def test_ping_sends_the_ping_command() -> None:
    MongoDiscovery("mongodb://host/", "db", "coll").ping()
    (client,) = FakeClient.instances
    assert client.admin.commands == ["ping"]


def test_ping_raises_when_atlas_is_unreachable() -> None:
    discovery = MongoDiscovery("mongodb://host/", "db", "coll")
    (client,) = FakeClient.instances
    client.admin.error = ConnectionError("no route to host")
    with pytest.raises(ConnectionError):
        discovery.ping()


def test_client_gives_up_on_an_unreachable_server_quickly() -> None:
    MongoDiscovery("mongodb://host/", "db", "coll")
    (client,) = FakeClient.instances
    assert client.options == {"serverSelectionTimeoutMS": mongo.SERVER_SELECTION_TIMEOUT_MS}
    assert mongo.SERVER_SELECTION_TIMEOUT_MS <= 10_000
