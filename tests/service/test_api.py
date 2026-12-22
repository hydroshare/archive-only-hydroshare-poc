from datetime import datetime

import pytest
from bson import ObjectId
from conftest import MockDiscovery
from fastapi.testclient import TestClient
from pydantic import SecretStr

from hs_discover_api.api import create_api_app
from hs_discover_api.config import Settings
from hs_discover_api.search_query import SearchQuery


@pytest.fixture
def client(discovery: MockDiscovery) -> TestClient:
    return TestClient(create_api_app(Settings(app_name="Test App"), discovery))


def test_health(client: TestClient, discovery: MockDiscovery) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert discovery.pipelines == []
    assert discovery.pings == 0


def test_ready_pings_atlas(client: TestClient, discovery: MockDiscovery) -> None:
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert discovery.pings == 1


def test_ready_is_503_when_atlas_is_unreachable(
    client: TestClient, discovery: MockDiscovery
) -> None:
    discovery.ping_error = ConnectionError("no route to host")
    response = client.get("/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}


def test_openapi_spec_describes_only_get_operations(client: TestClient) -> None:
    response = client.get("/api/openapi.json")
    assert response.status_code == 200
    paths = response.json()["paths"]
    assert {"/api/search", "/api/typeahead", "/health", "/ready", "/config.json"} <= set(paths)
    assert all(set(operations) == {"get"} for operations in paths.values())


def test_openapi_search_parameters_match_the_search_query(client: TestClient) -> None:
    spec = client.get("/api/openapi.json").json()
    documented = {p["name"] for p in spec["paths"]["/api/search"]["get"]["parameters"]}
    assert documented == set(SearchQuery.model_fields)
    typeahead = {p["name"] for p in spec["paths"]["/api/typeahead"]["get"]["parameters"]}
    assert typeahead == {"term", "field"}


def test_openapi_search_parameters_are_described(client: TestClient) -> None:
    spec = client.get("/api/openapi.json").json()
    parameters = spec["paths"]["/api/search"]["get"]["parameters"]
    assert all(p.get("description") for p in parameters)


def test_docs_page_is_served(client: TestClient) -> None:
    response = client.get("/api/docs")
    assert response.status_code == 200
    assert "/api/openapi.json" in response.text


def test_docs_can_be_disabled(discovery: MockDiscovery) -> None:
    client = TestClient(create_api_app(Settings(docs_enabled=False), discovery))
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404
    assert client.get("/api/search").status_code == 200


def test_config_json_contains_only_public_config(client: TestClient) -> None:
    response = client.get("/config.json")
    assert response.status_code == 200
    assert response.json() == {"appName": "Test App"}


def test_config_json_includes_storage_but_not_the_atlas_url(discovery: MockDiscovery) -> None:
    settings = Settings(
        atlas_connection_url=SecretStr("mongodb://u:atlas-secret@host/"),
        storage_bucket_resource="res-bucket",
        storage_bucket_published="pub-bucket",
        storage_access_key_id="GOOG1EKEY",
        storage_secret_access_key=SecretStr("hmac-secret"),
    )
    response = TestClient(create_api_app(settings, discovery)).get("/config.json")
    assert response.json()["storage"]["bucketPublished"] == "pub-bucket"
    assert "atlas-secret" not in response.text


def test_search_returns_the_results(client: TestClient, discovery: MockDiscovery) -> None:
    oid = ObjectId()
    discovery.result = [
        {
            "_id": oid,
            "name": "Streamflow",
            "score": 12.5,
            "dateModified": datetime(2024, 5, 6, 7, 8, 9, 123000),
            "document": [{"_id": oid, "keywords": ["water"]}],
        }
    ]
    response = client.get("/api/search", params={"term": "water"})
    assert response.status_code == 200
    assert response.json() == [
        {
            "_id": str(oid),
            "name": "Streamflow",
            "score": 12.5,
            "dateModified": "2024-05-06T07:08:09.123",
            "document": [{"_id": str(oid), "keywords": ["water"]}],
        }
    ]


def test_search_without_results_is_an_empty_list(client: TestClient) -> None:
    response = client.get("/api/search")
    assert response.status_code == 200
    assert response.json() == []


def test_search_builds_the_pipeline_from_the_parameters(
    client: TestClient, discovery: MockDiscovery
) -> None:
    client.get(
        "/api/search",
        params={
            "term": " water level ",
            "sortBy": "name",
            "order": "asc",
            "publishedStart": "2000",
            "pageNumber": "3",
            "pageSize": "10",
        },
    )
    (pipeline,) = discovery.pipelines
    search = pipeline[0]["$search"]
    assert search["sort"] == {"name": 1}
    assert {"range": {"path": "datePublished", "gte": datetime(2000, 1, 1)}} in search["compound"][
        "filter"
    ]
    assert search["compound"]["must"][0]["compound"]["should"][0]["autocomplete"]["query"] == (
        "water level"
    )
    assert pipeline[-3:-1] == [{"$skip": 20}, {"$limit": 10}]


def test_search_repeated_parameters_are_lists(client: TestClient, discovery: MockDiscovery) -> None:
    client.get(
        "/api/search?contentType=A&contentType=B&creativeWorkStatus=Published&creativeWorkStatus=Public"
    )
    must = discovery.pipelines[0][0]["$search"]["compound"]["must"]
    # Each content type is matched on two fields, so it gets two clauses
    content_types = [(c["term"]["path"], c["term"]["query"]) for c in must[0]["compound"]["should"]]
    assert content_types == [
        ("additionalType", "A"),
        ("content_types", "A"),
        ("additionalType", "B"),
        ("content_types", "B"),
    ]
    # Each status is matched on two fields, inside one compound clause per status
    statuses = [
        [(t["term"]["path"], t["term"]["query"]) for t in c["compound"]["should"]]
        for c in must[1]["compound"]["should"]
    ]
    assert statuses == [
        [("creativeWorkStatus", "Published"), ("creativeWorkStatus.name", "Published")],
        [("creativeWorkStatus", "Public"), ("creativeWorkStatus.name", "Public")],
    ]


def test_search_pagination_token_replaces_skip(
    client: TestClient, discovery: MockDiscovery
) -> None:
    client.get("/api/search", params={"paginationToken": "abc", "pageNumber": "4"})
    pipeline = discovery.pipelines[0]
    assert pipeline[0]["$search"]["searchAfter"] == "abc"
    assert not any("$skip" in stage for stage in pipeline)


@pytest.mark.parametrize(
    ("params", "message"),
    [
        ({"publishedStart": "0"}, "publishedStart is not a valid year"),
        ({"dateCreatedEnd": "10000"}, "dateCreatedEnd is not a valid year"),
        (
            {"dataCoverageStart": "2010", "dataCoverageEnd": "2000"},
            "dataCoverageEnd must be greater or equal to dataCoverageStart",
        ),
        ({"pageNumber": "0"}, "pageNumber must be greater than 0"),
        ({"pageSize": "-1"}, "pageSize must be greater than 0"),
        ({"pageNumber": "abc"}, "pageNumber"),
        ({"publishedStart": "abc"}, "publishedStart"),
        ({"publishedStart": ""}, "publishedStart"),
    ],
)
def test_search_invalid_parameters_are_400_with_detail(
    client: TestClient, discovery: MockDiscovery, params: dict[str, str], message: str
) -> None:
    response = client.get("/api/search", params=params)
    assert response.status_code == 400
    body = response.json()
    assert list(body) == ["detail"]
    assert message in body["detail"]
    assert discovery.pipelines == []


def test_typeahead_returns_the_results(client: TestClient, discovery: MockDiscovery) -> None:
    discovery.result = [{"name": "Streamflow", "highlights": [], "document": []}]
    response = client.get("/api/typeahead", params={"term": "stream"})
    assert response.status_code == 200
    assert response.json() == [{"name": "Streamflow", "highlights": [], "document": []}]


def test_typeahead_defaults_and_strips_parameters(
    client: TestClient, discovery: MockDiscovery
) -> None:
    client.get("/api/typeahead", params={"term": "  stream  "})
    search = discovery.pipelines[0][0]["$search"]
    paths = [c["autocomplete"]["path"] for c in search["compound"]["should"]]
    assert paths == ["name", "description", "keywords", "creator.name"]
    assert {c["autocomplete"]["query"] for c in search["compound"]["should"]} == {"stream"}


@pytest.mark.parametrize(
    ("field", "paths"),
    [
        ("creator", ["creator.name", "contributor.name"]),
        ("subject", ["keywords"]),
        ("funder", ["funding.funder.name"]),
        (" funder ", ["funding.funder.name"]),
    ],
)
def test_typeahead_field(
    client: TestClient, discovery: MockDiscovery, field: str, paths: list[str]
) -> None:
    client.get("/api/typeahead", params={"term": "x", "field": field})
    search = discovery.pipelines[0][0]["$search"]
    assert [c["autocomplete"]["path"] for c in search["compound"]["should"]] == paths


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
@pytest.mark.parametrize("path", ["/api/search", "/api/typeahead"])
def test_non_get_methods_are_rejected(client: TestClient, method: str, path: str) -> None:
    assert getattr(client, method)(path).status_code == 405


def test_unknown_path_is_404(client: TestClient) -> None:
    assert client.get("/api/nope").status_code == 404
    assert client.get("/search/").status_code == 404
