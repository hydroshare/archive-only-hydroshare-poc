"""Load the seed documents into the local Atlas container, for local development.

Run it with `make local-atlas-seed` (or `make local-atlas`, which also starts the container and
creates the search index). It only writes to a local database: it refuses any other host.

The documents in docker/atlas-local/seed have the shape of the discovery collection's documents
(the dataset_metadata.json contents plus _s3_filepath and first_creator). Like the HydroShare
indexer, this script parses the date strings to datetimes and replaces the document that has the
same _s3_filepath, so it can be run again. It also removes any other document, so the collection
always matches the seed documents.
"""

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.uri_parser import parse_uri

DEFAULT_URL = "mongodb://user:pass@localhost:27018/?directConnection=true"
DEFAULT_DB = "hydrosharebeta"
DEFAULT_COLLECTION = "discovery"
INDEX_NAME = "fuzzy_search"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "mongodb"}
SEED_DIR = Path(__file__).resolve().parent.parent / "docker" / "atlas-local" / "seed"

# Keys whose string values the HydroShare indexer converts to datetimes.
DATETIME_KEYS = {"datePublished", "dateCreated", "dateModified", "startDate", "endDate"}


def assert_local(url: str) -> None:
    """Exit unless every host in the connection URL is a local one."""
    if url.startswith("mongodb+srv:"):
        raise SystemExit(
            "Refusing to seed a mongodb+srv (Atlas) URL. This script is for local use."
        )
    hosts = {host for host, _ in parse_uri(url)["nodelist"]}
    if not hosts <= LOCAL_HOSTS:
        raise SystemExit(
            f"Refusing to seed {sorted(hosts - LOCAL_HOSTS)}. Only {sorted(LOCAL_HOSTS)}."
        )


def parse_datetimes(value: Any) -> Any:
    """Convert the date strings under DATETIME_KEYS to datetimes, at any depth."""
    if isinstance(value, list):
        return [parse_datetimes(item) for item in value]
    if isinstance(value, dict):
        return {
            key: datetime.fromisoformat(item)
            if key in DATETIME_KEYS and isinstance(item, str)
            else parse_datetimes(item)
            for key, item in value.items()
        }
    return value


def load_seed_documents(directory: Path = SEED_DIR) -> list[dict[str, Any]]:
    documents = [json.loads(path.read_text()) for path in sorted(directory.glob("*.json"))]
    return [parse_datetimes(document) for document in documents]


def wait_for_index(collection: Collection[dict[str, Any]], timeout_seconds: int = 120) -> None:
    """Wait until the search index can be queried, so searches work as soon as this script ends."""
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        indexes = list(collection.list_search_indexes(INDEX_NAME))
        if indexes and indexes[0].get("queryable"):
            return
        time.sleep(2)
    raise SystemExit(
        f"The {INDEX_NAME} search index is not ready after {timeout_seconds} seconds. "
        "Has it been created? Run: make local-atlas-index"
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--url", default=DEFAULT_URL, help="local connection URL")
    parser.add_argument("--db", default=DEFAULT_DB)
    parser.add_argument("--collection", default=DEFAULT_COLLECTION)
    args = parser.parse_args(argv)

    assert_local(args.url)
    collection = MongoClient(args.url)[args.db][args.collection]
    documents = load_seed_documents()
    for document in documents:
        collection.replace_one({"_s3_filepath": document["_s3_filepath"]}, document, upsert=True)
    paths = [document["_s3_filepath"] for document in documents]
    collection.delete_many({"_s3_filepath": {"$nin": paths}})
    print(f"Loaded {len(documents)} documents into {args.db}.{args.collection}")
    wait_for_index(collection)
    print(f"The {INDEX_NAME} search index is ready")


if __name__ == "__main__":
    main(sys.argv[1:])
