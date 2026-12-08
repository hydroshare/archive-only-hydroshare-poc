"""Compare the search API with the Django discovery endpoints, case by case.

Both services read the same Atlas database, so for the same request they should return the same
results in the same order, with the same fields. This script sends a list of requests to both and
reports every difference. Run it by hand (see docs/deploy.md and tests/manual-checklist.md):

    make proxy-app                               # in one terminal, the deployed service on :8081
    make compare                                 # in another, against beta
    make compare ARGS="--only sort"              # only the cases whose name contains "sort"

The Django endpoint is public, so it needs no credentials. The service is reached through the Cloud
Run proxy, which supplies yours. Nothing here is secret and nothing is written anywhere.

Both sides are queried one after the other, so data changing in between can show up as a
difference. Run the script again before treating a difference as a bug.
"""

import argparse
import math
import sys
from dataclasses import dataclass
from typing import Any

import httpx

DJANGO_URL = "https://beta.hydroshare.org/hsapi/discovery-atlas"
SERVICE_URL = "http://localhost:8081/api"
TIMEOUT_SECONDS = 60
MAX_DIFFERENCES_SHOWN = 5

Params = tuple[tuple[str, str], ...]


@dataclass(frozen=True)
class Case:
    name: str
    endpoint: str  # "search" or "typeahead"
    params: Params = ()
    # Also fetch the next page with the paginationToken that each side returned for this request.
    next_page_by_token: bool = False


@dataclass
class Reply:
    status: int | None
    body: Any = None
    error: str | None = None


def build_cases() -> list[Case]:
    size = (("pageSize", "5"),)
    cases = [
        Case("no parameters", "search", size),
        Case("term, short", "search", (("term", "water"), *size)),
        Case("term, long (fuzzy)", "search", (("term", "streamflows"), *size)),
        Case("term, several words (phrase)", "search", (("term", "water quality"), *size)),
        Case("term with no matches", "search", (("term", "zzzzqqqqxxxx"), *size)),
    ]
    for sort_by in ("name", "dateCreated", "lastModified", "creatorName", "viewCount"):
        for order in ("asc", "desc"):
            cases.append(
                Case(
                    f"sort {sort_by} {order}",
                    "search",
                    (("sortBy", sort_by), ("order", order), *size),
                )
            )
    cases += [
        Case("sort relevance", "search", (("term", "water"), ("sortBy", "relevance"), *size)),
        Case("sort by name, no order", "search", (("sortBy", "name"), *size)),
        Case("status Published", "search", (("creativeWorkStatus", "Published"), *size)),
        Case("status Public", "search", (("creativeWorkStatus", "Public"), *size)),
        Case(
            "several statuses",
            "search",
            (("creativeWorkStatus", "Published"), ("creativeWorkStatus", "Public"), *size),
        ),
        Case("content type", "search", (("contentType", "CompositeResource"), *size)),
        Case(
            "several content types",
            "search",
            (("contentType", "CompositeResource"), ("contentType", "GeoRasterLogicalFile"), *size),
        ),
        Case("creator name", "search", (("creatorName", "Smith"), *size)),
        Case("keyword", "search", (("keyword", "water"), *size)),
        Case("provider name", "search", (("providerName", "HydroShare"), *size)),
        Case(
            "funder name",
            "search",
            (("fundingFunderName", "National Science Foundation"), *size),
        ),
        Case("grant name", "search", (("fundingGrantName", "Collaborative"), *size)),
        Case("part name", "search", (("hasPartName", "data"), *size)),
        Case("is part of name", "search", (("isPartOfName", "data"), *size)),
        Case("associated media name", "search", (("associatedMediaName", "data"), *size)),
        Case(
            "published years",
            "search",
            (("publishedStart", "2015"), ("publishedEnd", "2020"), *size),
        ),
        Case("created from year", "search", (("dateCreatedStart", "2022"), *size)),
        Case("created to year", "search", (("dateCreatedEnd", "2015"), *size)),
        Case("modified from year", "search", (("dateModifiedStart", "2025"), *size)),
        Case(
            "data coverage years",
            "search",
            (("dataCoverageStart", "2000"), ("dataCoverageEnd", "2010"), *size),
        ),
        Case(
            "term, creator and keyword together",
            "search",
            (("term", "water"), ("creatorName", "Smith"), ("keyword", "water"), *size),
        ),
        Case("second page by page number", "search", (("pageNumber", "2"), *size)),
        Case("page size 1", "search", (("pageSize", "1"),)),
        Case(
            "next page by pagination token",
            "search",
            (("term", "water"), *size),
            next_page_by_token=True,
        ),
        Case("typeahead", "typeahead", (("term", "wat"),)),
        Case("typeahead, creator", "typeahead", (("term", "Smi"), ("field", "creator"))),
        Case("typeahead, subject", "typeahead", (("term", "hydro"), ("field", "subject"))),
        Case("typeahead, funder", "typeahead", (("term", "Nation"), ("field", "funder"))),
        Case("typeahead, unknown field", "typeahead", (("term", "wat"), ("field", "other"))),
        Case("invalid: year 0", "search", (("publishedStart", "0"),)),
        Case("invalid: year not a number", "search", (("publishedStart", "abc"),)),
        Case(
            "invalid: end before start",
            "search",
            (("publishedStart", "2010"), ("publishedEnd", "2000")),
        ),
        Case("invalid: page number 0", "search", (("pageNumber", "0"),)),
        Case("invalid: page size -1", "search", (("pageSize", "-1"),)),
        Case("invalid: page number not a number", "search", (("pageNumber", "abc"),)),
    ]
    return cases


def fetch(client: httpx.Client, base_url: str, case: Case, params: Params) -> Reply:
    try:
        response = client.get(f"{base_url}/{case.endpoint}", params=list(params))
    except httpx.HTTPError as error:
        return Reply(None, error=f"{type(error).__name__}: {error}")
    try:
        body: Any = response.json()
    except ValueError:
        body = response.text[:200]
    return Reply(response.status_code, body)


def is_number(value: Any) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def differences(django: Any, service: Any, path: str = "$") -> list[str]:
    """Every place where the two JSON values differ. Floats match within a small tolerance."""
    if is_number(django) and is_number(service):
        if math.isclose(django, service, rel_tol=1e-6, abs_tol=1e-9):
            return []
        return [f"{path}: django {django!r}, service {service!r}"]
    if isinstance(django, dict) and isinstance(service, dict):
        found = []
        for key in sorted(set(django) | set(service)):
            if key not in service:
                found.append(f"{path}.{key}: only in django")
            elif key not in django:
                found.append(f"{path}.{key}: only in service")
            else:
                found += differences(django[key], service[key], f"{path}.{key}")
        return found
    if isinstance(django, list) and isinstance(service, list):
        found = []
        if len(django) != len(service):
            found.append(f"{path}: django has {len(django)} items, service has {len(service)}")
        for index, (d, s) in enumerate(zip(django, service, strict=False)):
            found += differences(d, s, f"{path}[{index}]")
        return found
    if django != service:
        return [f"{path}: django {short(django)}, service {short(service)}"]
    return []


def short(value: Any, limit: int = 80) -> str:
    text = repr(value)
    return text if len(text) <= limit else text[: limit - 3] + "..."


def result_ids(body: Any) -> list[Any]:
    return [item.get("_id") if isinstance(item, dict) else item for item in body]


def compare(django: Reply, service: Reply) -> tuple[list[str], list[str], int | None]:
    """Returns the problems, informational notes and the number of results (None if not a list)."""
    problems: list[str] = []
    notes: list[str] = []
    for label, reply in (("django", django), ("service", service)):
        if reply.error:
            problems.append(f"{label} request failed: {reply.error}")
    if problems:
        return problems, notes, None

    if django.status != service.status:
        problems.append(f"status: django {django.status}, service {service.status}")
        return problems, notes, None

    if django.status == 400:
        for label, reply in (("django", django), ("service", service)):
            if not isinstance(reply.body, dict) or set(reply.body) != {"detail"}:
                problems.append(f"{label} 400 body is not {{'detail': ...}}: {short(reply.body)}")
        if not problems and django.body != service.body:
            notes.append("error messages differ (status and body shape match)")
        return problems, notes, None

    if django.status != 200:
        problems.append(f"both returned status {django.status}")
        return problems, notes, None

    if not isinstance(django.body, list) or not isinstance(service.body, list):
        problems.append("a response is not a list")
        return problems, notes, None

    django_ids, service_ids = result_ids(django.body), result_ids(service.body)
    if django_ids != service_ids:
        problems.append(f"results differ: django {short(django_ids)}, service {short(service_ids)}")
        return problems, notes, len(django.body)
    return differences(django.body, service.body), notes, len(django.body)


def last_token(reply: Reply) -> str | None:
    body = reply.body
    if reply.status == 200 and isinstance(body, list) and body and isinstance(body[-1], dict):
        token = body[-1].get("paginationToken")
        return token if isinstance(token, str) else None
    return None


def run_case(client: httpx.Client, django_url: str, service_url: str, case: Case) -> bool:
    django = fetch(client, django_url, case, case.params)
    service = fetch(client, service_url, case, case.params)
    problems, notes, count = compare(django, service)

    if case.next_page_by_token and not problems:
        django_token, service_token = last_token(django), last_token(service)
        if django_token is None or service_token is None:
            problems.append("no paginationToken to continue from")
        else:
            django2 = fetch(
                client, django_url, case, (*case.params, ("paginationToken", django_token))
            )
            service2 = fetch(
                client, service_url, case, (*case.params, ("paginationToken", service_token))
            )
            more_problems, more_notes, more_count = compare(django2, service2)
            problems += [f"next page: {p}" for p in more_problems]
            notes += [f"next page: {n}" for n in more_notes]
            if more_count == 0:
                notes.append("next page had no results")

    status = "FAIL" if problems else "ok  "
    detail = f"results: {count}" if count is not None else f"status {django.status}"
    if count == 0:
        notes.append("no results on either side, a weak check")
    print(f"{status} {case.name} ({detail})")
    for problem in problems[:MAX_DIFFERENCES_SHOWN]:
        print(f"       {problem}")
    if len(problems) > MAX_DIFFERENCES_SHOWN:
        print(f"       ... and {len(problems) - MAX_DIFFERENCES_SHOWN} more")
    for note in notes:
        print(f"       note: {note}")
    return not problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--django-url", default=DJANGO_URL, help="Django discovery-atlas base URL")
    parser.add_argument("--service-url", default=SERVICE_URL, help="the service's /api base URL")
    parser.add_argument("--only", default="", help="run only cases whose name contains this text")
    args = parser.parse_args(argv)

    cases = [case for case in build_cases() if args.only.lower() in case.name.lower()]
    if not cases:
        print(f"No case name contains {args.only!r}")
        return 2
    print(f"django:  {args.django_url}\nservice: {args.service_url}\n")

    with httpx.Client(timeout=TIMEOUT_SECONDS) as client:
        results = [run_case(client, args.django_url, args.service_url, case) for case in cases]

    failed = results.count(False)
    print(f"\n{len(results) - failed} of {len(results)} cases match")
    if failed:
        print(
            "Data may have changed between the two calls. Run again before trusting a difference."
        )
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
