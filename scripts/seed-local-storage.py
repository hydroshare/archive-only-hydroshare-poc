"""Load the seed resources into the local store, for local development.

Run it with `make local-storage` (which also starts the store). It writes through the filer of the
local SeaweedFS container (docker-compose.yml), whose plain HTTP API needs no signing, and it
refuses any other host. The resource landing page then reads the objects through the store's S3
gateway, as it reads the buckets in a deployment.

The objects are the files of the folders in docker/seed/resources, in the published bucket or the
resource bucket by the resource's status (see seed_resources). The script empties both buckets
first, so they always match the seed resources and it can be run again.
"""

import argparse
import sys
import time
import urllib.parse
from collections.abc import Callable

import httpx

from seed_resources import BUCKETS, SeedResource, content_type, load_resources, objects_by_bucket

DEFAULT_FILER_URL = "http://localhost:8888"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "storage"}


def assert_local(url: str) -> None:
    """Exit unless the filer URL is a local one."""
    host = urllib.parse.urlsplit(url).hostname
    if host not in LOCAL_HOSTS:
        raise SystemExit(f"Refusing to seed {host!r}. Only {sorted(LOCAL_HOSTS)}.")


def request(
    method: str,
    url: str,
    content: bytes | None = None,
    headers: dict[str, str] | None = None,
    timeout: float = 30,
) -> httpx.Response:
    """Send a request to the filer. Raises HTTPStatusError on an error status."""
    response = httpx.request(method, url, content=content, headers=headers, timeout=timeout)
    response.raise_for_status()
    return response


def wait_for_filer(
    filer_url: str, timeout_seconds: int = 60, sleep: Callable[[float], None] = time.sleep
) -> None:
    """Wait until the filer accepts a write, so the script can run right after the container starts.

    The filer answers reads before the master has a leader, but a write then hangs.
    """
    deadline = time.monotonic() + timeout_seconds
    marker = bucket_path(filer_url, next(iter(BUCKETS.values())), ".ready")
    while True:
        try:
            request("PUT", marker, content=b"ready", timeout=5)
            request("DELETE", marker, timeout=5)
            return
        except httpx.TransportError:
            if time.monotonic() >= deadline:
                raise SystemExit(
                    f"The store does not accept writes at {filer_url} "
                    f"after {timeout_seconds} seconds. "
                    "Is it running? Run: make local-storage"
                ) from None
            sleep(1)


def bucket_path(filer_url: str, bucket: str, key: str = "") -> str:
    return f"{filer_url}/buckets/{urllib.parse.quote(bucket)}/{urllib.parse.quote(key, safe='/')}"


def list_entries(filer_url: str, bucket: str) -> list[str]:
    """The names of the entries at the top of a bucket, which are the resource folders."""
    names: list[str] = []
    last = ""
    while True:
        query = urllib.parse.urlencode({"limit": 1000, "lastFileName": last})
        response = request(
            "GET",
            f"{bucket_path(filer_url, bucket)}?{query}",
            headers={"Accept": "application/json"},
        )
        entries = response.json().get("Entries") or []
        page = [entry["FullPath"].rsplit("/", 1)[-1] for entry in entries]
        names.extend(page)
        # A short page is the last one. A page that does not move on would repeat for ever.
        if len(page) < 1000 or page[-1] == last:
            return names
        last = page[-1]


def seed_storage(filer_url: str, resources: list[SeedResource]) -> dict[str, int]:
    """Empty the buckets and store the resources' files. Returns the number of objects by bucket."""
    counts: dict[str, int] = {}
    for bucket, objects in objects_by_bucket(resources).items():
        try:
            names = list_entries(filer_url, bucket)
        except httpx.HTTPStatusError as error:
            if error.response.status_code != 404:
                raise
            names = []
        for name in names:
            request("DELETE", f"{bucket_path(filer_url, bucket, name)}?recursive=true")
        for key, body in objects.items():
            request(
                "PUT",
                bucket_path(filer_url, bucket, key),
                content=body,
                headers={"Content-Type": content_type(key)},
            )
        counts[bucket] = len(objects)
    return counts


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--filer-url", default=DEFAULT_FILER_URL, help="local filer URL")
    args = parser.parse_args(argv)

    assert_local(args.filer_url)
    wait_for_filer(args.filer_url)
    counts = seed_storage(args.filer_url, load_resources())
    for bucket in BUCKETS.values():
        print(f"Stored {counts[bucket]} objects in {bucket}")


if __name__ == "__main__":
    main(sys.argv[1:])
