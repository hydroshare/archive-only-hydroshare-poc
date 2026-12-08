"""Read-only access to the discovery collection in MongoDB Atlas."""

from typing import Any, Protocol, Self

from pymongo import MongoClient

from hs_discover_api.config import Settings


class Discovery(Protocol):
    """What the routes need from the discovery collection."""

    def aggregate(self, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]: ...


class MongoDiscovery:
    """The discovery collection, read through one MongoClient (which connects on first use)."""

    def __init__(self, connection_url: str, db_name: str, collection_name: str) -> None:
        self._client: MongoClient[dict[str, Any]] = MongoClient(connection_url)
        self._collection = self._client[db_name][collection_name]

    @classmethod
    def from_settings(cls, settings: Settings) -> Self:
        if settings.atlas_connection_url is None:
            raise ValueError("ATLAS_CONNECTION_URL must be set to the MongoDB Atlas connection URL")
        return cls(
            settings.atlas_connection_url.get_secret_value(),
            settings.atlas_db_name,
            settings.atlas_collection,
        )

    def aggregate(self, pipeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return list(self._collection.aggregate(pipeline))
