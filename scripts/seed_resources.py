"""The local seed resources, shared by the Atlas and the storage seed scripts.

Each folder in docker/seed/resources is a resource as it is in a bucket: the folder name is the
resource id, `.hsjsonld/dataset_metadata.json` is the metadata file, and `data/contents` holds the
files. Search reads the discovery collection and the landing page reads the buckets, so both are
made from the same folders and match.

HydroShare makes the discovery collection's document from the metadata file (see
`_index_metadata` in hs_core/hydroshare_atlas_discovery_collection.py in the HydroShare
repository): the date strings become datetimes, `_s3_filepath` is the key of the metadata file and
`first_creator` is the first creator. `atlas_document` does the same.
"""

import copy
import json
import mimetypes
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

SEED_DIR = Path(__file__).resolve().parent.parent / "docker" / "seed" / "resources"
METADATA_KEY = ".hsjsonld/dataset_metadata.json"

# The buckets of the local store: one for published resources and one for the others.
BUCKETS = {"published": "local-published", "resource": "local-resource"}

# Keys whose string values the HydroShare indexer converts to datetimes.
DATETIME_KEYS = {"datePublished", "dateCreated", "dateModified", "startDate", "endDate"}

_RESOURCE_ID = re.compile(r"^[0-9a-f]{32}$")


@dataclass(frozen=True)
class SeedResource:
    resource_id: str
    #: The metadata file, as written.
    metadata: dict[str, Any]
    #: Every file of the resource, by object key (`<id>/...`), the metadata file included.
    files: dict[str, bytes]

    @property
    def bucket(self) -> str:
        """The bucket the resource is in. Published resources are in their own bucket."""
        status = self.metadata.get("creativeWorkStatus") or {}
        return BUCKETS["published"] if status.get("name") == "Published" else BUCKETS["resource"]


def load_resources(directory: Path = SEED_DIR) -> list[SeedResource]:
    """Read the seed resources, ordered by id.

    Raises ValueError for a folder that is not a resource id, has no metadata file, or whose
    metadata names another resource.
    """
    resources = []
    for folder in sorted(path for path in directory.iterdir() if path.is_dir()):
        resource_id = folder.name
        if not _RESOURCE_ID.match(resource_id):
            raise ValueError(f"{folder.name} is not a resource id (32 hexadecimal characters)")
        metadata_path = folder / METADATA_KEY
        if not metadata_path.is_file():
            raise ValueError(f"{resource_id} has no {METADATA_KEY}")
        metadata = json.loads(metadata_path.read_text())
        if metadata.get("resource_id") != resource_id:
            raise ValueError(f"{resource_id} has the metadata of {metadata.get('resource_id')!r}")
        files = {
            f"{resource_id}/{path.relative_to(folder).as_posix()}": path.read_bytes()
            for path in sorted(folder.rglob("*"))
            if path.is_file()
        }
        resources.append(SeedResource(resource_id, metadata, files))
    return resources


def parse_datetimes(value: Any) -> Any:
    """Convert the date strings under DATETIME_KEYS to datetimes, at any depth.

    A string that is not a date is left as it is, as the HydroShare indexer does.
    """
    if isinstance(value, list):
        return [parse_datetimes(item) for item in value]
    if isinstance(value, dict):
        return {key: _parse(key, item) for key, item in value.items()}
    return value


def _parse(key: str, value: Any) -> Any:
    if key in DATETIME_KEYS and isinstance(value, str):
        try:
            return datetime.fromisoformat(value)
        except ValueError:
            return value
    return parse_datetimes(value)


def atlas_document(resource: SeedResource) -> dict[str, Any]:
    """The discovery collection's document for a resource."""
    document: dict[str, Any] = parse_datetimes(copy.deepcopy(resource.metadata))
    document["_s3_filepath"] = f"{resource.resource_id}/{METADATA_KEY}"
    creators = document.get("creator")
    first_creator = creators[0] if creators else None
    if first_creator and first_creator.get("name"):
        # Names with leading spaces sort badly, so the indexer strips them.
        first_creator["name"] = first_creator["name"].strip()
    document["first_creator"] = first_creator
    return document


def content_type(key: str) -> str:
    """The content type to store an object with."""
    if key.endswith(".json"):
        return "application/json"
    return mimetypes.guess_type(key)[0] or "application/octet-stream"


def objects_by_bucket(resources: list[SeedResource]) -> dict[str, dict[str, bytes]]:
    """The objects to store, by bucket and then key. Both buckets are present, even when empty."""
    buckets: dict[str, dict[str, bytes]] = {name: {} for name in BUCKETS.values()}
    for resource in resources:
        buckets[resource.bucket].update(resource.files)
    return buckets
