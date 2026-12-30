"""Load the seed documents into the local Atlas container, for local development.

Run it with `make local-atlas-seed` (or `make local-atlas`, which also starts the container and
creates the search index). It only writes to a local database: it refuses any other host.

The documents are made from the metadata files in docker/seed/resources, the way the HydroShare
indexer makes them (see seed_resources.atlas_document), and the same folders are loaded into the
local store by seed-local-storage.py. The script replaces the document that has the same
_s3_filepath, so it can be run again. It also removes any other document, so the collection always
matches the seed resources.
"""

import argparse
import sys
import time
from typing import Any

from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.uri_parser import parse_uri

from seed_resources import atlas_document, load_resources

DEFAULT_URL = "mongodb://user:pass@localhost:27018/?directConnection=true"
DEFAULT_DB = "hydrosharebeta"
DEFAULT_COLLECTION = "discovery"
INDEX_NAME = "fuzzy_search"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "mongodb"}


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


def load_seed_documents() -> list[dict[str, Any]]:
    return [atlas_document(resource) for resource in load_resources()]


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
