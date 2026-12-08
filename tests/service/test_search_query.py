from datetime import UTC, datetime
from typing import Any

import pytest
from bson import ObjectId
from pydantic import ValidationError

from hs_discover_api.config import Settings
from hs_discover_api.search_query import (
    SearchQuery,
    SearchTuning,
    build_search_pipeline,
    build_typeahead_pipeline,
    to_json_safe,
)

TUNING = SearchTuning.from_settings(Settings())


def search_stage(query: SearchQuery, tuning: SearchTuning = TUNING) -> dict[str, Any]:
    stage: dict[str, Any] = query.stages(tuning)[0]["$search"]
    return stage


def compound(query: SearchQuery) -> dict[str, Any]:
    result: dict[str, Any] = search_stage(query)["compound"]
    return result


def autocompletes(clauses: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {c["autocomplete"]["path"]: c["autocomplete"] for c in clauses if "autocomplete" in c}


def test_no_parameters() -> None:
    query = SearchQuery()
    stages = query.stages(TUNING)
    search = stages[0]["$search"]
    assert search["index"] == "fuzzy_search"
    assert search["concurrent"] is True
    assert search["returnStoredSource"] is True
    assert search["highlight"] == {
        "path": ["name", "description", "keywords", "creator.name", "contributor.name"]
    }
    assert search["sort"] == {"dateModified": -1}
    assert "searchAfter" not in search
    assert search["compound"]["must"] == []
    assert search["compound"]["filter"] == [
        {"compound": {"mustNot": [{"equals": {"path": "dateCreated", "value": None}}]}},
        {"term": {"path": "@type", "query": "ScientificDataset"}},
    ]
    assert search["compound"]["should"] == [
        {
            "range": {
                "path": "datePublished",
                "gte": datetime.min,
                "score": {"boost": {"value": 10}},
            }
        }
    ]
    assert stages[1] == {
        "$set": {
            "score": {"$meta": "searchScore"},
            "highlights": {"$meta": "searchHighlights"},
            "paginationToken": {"$meta": "searchSequenceToken"},
        }
    }
    # No relevance threshold without a term, creator or keyword
    assert len(stages) == 2


def test_term_searches_all_fields_with_boosts() -> None:
    query = SearchQuery(term="water")
    must = compound(query)["must"]
    assert len(must) == 1
    paths = autocompletes(must[0]["compound"]["should"])
    boosts = {path: clause["score"]["boost"]["value"] for path, clause in paths.items()}
    assert boosts == {
        "name": 5,
        "description": 3,
        "keywords": 3,
        "creator.name": 5,
        "first_creator.name": 5,
        "contributor.name": 5,
    }
    assert all(clause["query"] == "water" for clause in paths.values())
    assert all("fuzzy" not in clause for clause in paths.values())


def test_term_is_stripped() -> None:
    assert SearchQuery(term="  water  ").term == "water"


def test_long_term_is_fuzzy() -> None:
    must = compound(SearchQuery(term="watershed!"))["must"]
    clauses = autocompletes(must[0]["compound"]["should"])
    assert all(clause["fuzzy"] == {"maxEdits": 1} for clause in clauses.values())


def test_fuzzy_threshold_is_configurable() -> None:
    tuning = SearchTuning.from_settings(Settings(search_fuzzy_min_term_length=3))
    must = SearchQuery(term="abc").stages(tuning)[0]["$search"]["compound"]["must"]
    clauses = autocompletes(must[0]["compound"]["should"])
    assert all("fuzzy" in clause for clause in clauses.values())


def test_term_adds_relevance_threshold() -> None:
    stages = SearchQuery(term="water").stages(TUNING)
    assert stages[-1] == {"$match": {"score": {"$gt": 0.3}}}


@pytest.mark.parametrize(
    "params",
    [{"creatorName": "Jane"}, {"keyword": "snow"}],
)
def test_creator_and_keyword_add_relevance_threshold(params: dict[str, str]) -> None:
    assert SearchQuery.model_validate(params).stages(TUNING)[-1] == {
        "$match": {"score": {"$gt": 0.3}}
    }


def test_other_filters_do_not_add_relevance_threshold() -> None:
    assert len(SearchQuery(providerName="CUAHSI").stages(TUNING)) == 2


def test_multi_word_term_adds_phrase_boosts() -> None:
    should = compound(SearchQuery(term="water level"))["should"]
    phrases = {c["phrase"]["path"]: c["phrase"] for c in should if "phrase" in c}
    assert {p: c["score"]["boost"]["value"] for p, c in phrases.items()} == {
        "name": 15,
        "description": 9,
        "keywords": 9,
    }
    assert all(c["query"] == "water level" for c in phrases.values())


def test_single_word_term_has_no_phrase_boosts() -> None:
    should = compound(SearchQuery(term="water"))["should"]
    assert not any("phrase" in c for c in should)


@pytest.mark.parametrize(
    ("sort_by", "order", "expected"),
    [
        (None, None, {"dateModified": -1}),
        (None, "asc", {"dateModified": -1}),
        ("name", "asc", {"name": 1}),
        ("name", "desc", {"name": -1}),
        ("name", None, {"name": -1}),
        ("dateCreated", "asc", {"dateCreated": 1}),
        ("lastModified", "desc", {"dateModified": -1}),
        ("lastModified", "asc", {"dateModified": 1}),
        ("creatorName", "asc", {"first_creator.name": 1}),
        ("viewCount", "desc", {"viewCount": -1}),
        ("relevance", "asc", None),
        ("relevance", None, None),
        ("unknown", "asc", None),
    ],
)
def test_sort(sort_by: str | None, order: str | None, expected: dict[str, int] | None) -> None:
    search = search_stage(SearchQuery(sortBy=sort_by, order=order))
    if expected is None:
        assert "sort" not in search
    else:
        assert search["sort"] == expected


def test_pagination_token_is_search_after() -> None:
    assert search_stage(SearchQuery(paginationToken="abc"))["searchAfter"] == "abc"


@pytest.mark.parametrize(
    ("params", "expected_types"),
    [
        ({"contentType": ["Dataset"]}, ["Dataset"]),
        ({"contentType": ["A", "B"]}, ["A", "B"]),
    ],
)
def test_content_type_matches_both_paths(
    params: dict[str, list[str]], expected_types: list[str]
) -> None:
    must = compound(SearchQuery.model_validate(params))["must"]
    assert must == [
        {
            "compound": {
                "should": [
                    {"term": {"path": path, "query": content_type}}
                    for content_type in expected_types
                    for path in ("additionalType", "content_types")
                ]
            }
        }
    ]


def status_clause(status: str) -> dict[str, Any]:
    return {
        "compound": {
            "should": [
                {"term": {"path": "creativeWorkStatus", "query": status}},
                {"term": {"path": "creativeWorkStatus.name", "query": status}},
            ]
        }
    }


def test_single_creative_work_status() -> None:
    must = compound(SearchQuery(creativeWorkStatus=["Published"]))["must"]
    assert must == [status_clause("Published")]


def test_multiple_creative_work_statuses() -> None:
    must = compound(SearchQuery(creativeWorkStatus=["Published", "Public"]))["must"]
    assert must == [{"compound": {"should": [status_clause("Published"), status_clause("Public")]}}]


@pytest.mark.parametrize(
    ("param", "path"),
    [
        ("keyword", "keywords"),
        ("providerName", "provider.name"),
        ("hasPartName", "hasPart.name"),
        ("isPartOfName", "isPartOf.name"),
        ("associatedMediaName", "associatedMedia.name"),
        ("fundingGrantName", "funding.name"),
        ("fundingFunderName", "funding.funder.name"),
    ],
)
def test_text_filters(param: str, path: str) -> None:
    must = compound(SearchQuery.model_validate({param: "x"}))["must"]
    assert must == [{"text": {"path": path, "query": "x"}}]


def test_creator_name_filter_searches_creators_and_contributors() -> None:
    must = compound(SearchQuery(creatorName="Jane"))["must"]
    assert must == [{"text": {"path": ["creator.name", "contributor.name"], "query": "Jane"}}]


def test_creator_name_filter_boosts() -> None:
    should = compound(SearchQuery(creatorName="Jane"))["should"]
    boosts = {
        path: clause["fuzzy"] and clause["score"]["boost"]["value"]
        for path, clause in autocompletes(should).items()
    }
    assert boosts == {"creator.name": 5, "first_creator.name": 5, "contributor.name": 4}


def test_keyword_filter_boost() -> None:
    should = compound(SearchQuery(keyword="snow"))["should"]
    clause = autocompletes(should)["keywords"]
    assert clause["query"] == "snow"
    assert clause["fuzzy"] == {"maxEdits": 1}
    assert clause["score"] == {"boost": {"value": 3}}


def test_funder_filter_boost() -> None:
    should = compound(SearchQuery(fundingFunderName="NSF"))["should"]
    assert autocompletes(should)["funding.funder.name"]["score"] == {"boost": {"value": 3}}


def test_date_range_filters() -> None:
    filters = compound(
        SearchQuery(
            publishedStart=2000,
            publishedEnd=2010,
            dateCreatedStart=2001,
            dateModifiedEnd=2005,
        )
    )["filter"]
    assert {
        "range": {"path": "datePublished", "gte": datetime(2000, 1, 1), "lt": datetime(2011, 1, 1)}
    } in filters
    assert {"range": {"path": "dateCreated", "gte": datetime(2001, 1, 1)}} in filters
    assert {"range": {"path": "dateModified", "lt": datetime(2006, 1, 1)}} in filters


def test_data_coverage_filters() -> None:
    filters = compound(SearchQuery(dataCoverageStart=1990, dataCoverageEnd=2000))["filter"]
    assert {"range": {"path": "temporalCoverage.startDate", "gte": datetime(1990, 1, 1)}} in filters
    assert {"range": {"path": "temporalCoverage.endDate", "lt": datetime(2001, 1, 1)}} in filters


def test_same_start_and_end_year_is_allowed() -> None:
    assert SearchQuery(publishedStart=2000, publishedEnd=2000).publishedEnd == 2000


def test_empty_strings_become_none() -> None:
    query = SearchQuery(
        term="", sortBy="", order=" ", providerName="", creatorName="", keyword="  "
    )
    assert query.term is None
    assert query.sortBy is None
    assert query.order is None
    assert query.providerName is None
    assert query.creatorName is None
    assert query.keyword is None
    assert compound(query)["must"] == []


def test_list_fields_drop_empty_values() -> None:
    query = SearchQuery(contentType=["", " A ", "  "], creativeWorkStatus=[""])
    assert query.contentType == ["A"]
    assert query.creativeWorkStatus == []


def test_list_fields_accept_none() -> None:
    assert SearchQuery(contentType=None).contentType == []


@pytest.mark.parametrize("field", ["publishedStart", "dateCreatedEnd", "dataCoverageStart"])
@pytest.mark.parametrize("year", [0, -1, 10000])
def test_invalid_year(field: str, year: int) -> None:
    with pytest.raises(ValidationError, match=f"{field} is not a valid year"):
        SearchQuery.model_validate({field: year})


@pytest.mark.parametrize(
    ("start", "end"),
    [
        ("dataCoverageStart", "dataCoverageEnd"),
        ("publishedStart", "publishedEnd"),
        ("dateCreatedStart", "dateCreatedEnd"),
        ("dateModifiedStart", "dateModifiedEnd"),
    ],
)
def test_end_before_start_is_invalid(start: str, end: str) -> None:
    with pytest.raises(ValidationError, match=f"{end} must be greater or equal to {start}"):
        SearchQuery.model_validate({start: 2010, end: 2000})


@pytest.mark.parametrize("field", ["pageNumber", "pageSize"])
@pytest.mark.parametrize("value", [0, -1])
def test_invalid_page(field: str, value: int) -> None:
    with pytest.raises(ValidationError, match=f"{field} must be greater than 0"):
        SearchQuery.model_validate({field: value})


def test_non_numeric_year_is_invalid() -> None:
    with pytest.raises(ValidationError):
        SearchQuery.model_validate({"publishedStart": "abc"})


def test_numeric_strings_are_accepted() -> None:
    query = SearchQuery.model_validate({"publishedStart": "2000", "pageNumber": "2"})
    assert query.publishedStart == 2000
    assert query.pageNumber == 2


def test_search_pipeline_pages_with_skip_and_limit() -> None:
    stages = build_search_pipeline(SearchQuery(pageNumber=3, pageSize=10), TUNING)
    assert stages[-3:-1] == [{"$skip": 20}, {"$limit": 10}]
    assert stages[-1] == {
        "$lookup": {
            "from": "discovery",
            "localField": "_id",
            "foreignField": "_id",
            "as": "document",
        }
    }


def test_search_pipeline_defaults_to_first_page_of_20() -> None:
    stages = build_search_pipeline(SearchQuery(), TUNING)
    assert stages[-3:-1] == [{"$skip": 0}, {"$limit": 20}]


def test_search_pipeline_with_token_has_no_skip() -> None:
    stages = build_search_pipeline(SearchQuery(paginationToken="abc", pageNumber=5), TUNING)
    assert not any("$skip" in stage for stage in stages)
    assert stages[-2] == {"$limit": 20}


def test_tuning_is_applied() -> None:
    tuning = SearchTuning.from_settings(
        Settings(
            atlas_search_index="other_index",
            atlas_collection="other",
            search_boost_name=50,
            search_boost_phrase_name=150,
            search_boost_date_published=1,
            search_relevance_score_threshold=0.9,
        )
    )
    query = SearchQuery(term="water level")
    stages = build_search_pipeline(query, tuning)
    search = stages[0]["$search"]
    assert search["index"] == "other_index"
    name_clause = autocompletes(search["compound"]["must"][0]["compound"]["should"])["name"]
    assert name_clause["score"] == {"boost": {"value": 50}}
    phrase = search["compound"]["should"][0]["phrase"]
    assert phrase["score"] == {"boost": {"value": 150}}
    assert search["compound"]["should"][-1]["range"]["score"] == {"boost": {"value": 1}}
    assert {"$match": {"score": {"$gt": 0.9}}} in stages
    assert stages[-1]["$lookup"]["from"] == "other"


def test_typeahead_default_fields() -> None:
    stages = build_typeahead_pipeline("wat", "term", TUNING)
    search = stages[0]["$search"]
    paths = ["name", "description", "keywords", "creator.name"]
    assert search["index"] == "fuzzy_search"
    assert search["highlight"] == {"path": paths}
    assert search["concurrent"] is True
    assert search["returnStoredSource"] is True
    assert search["compound"]["should"] == [
        {"autocomplete": {"query": "wat", "path": path, "fuzzy": {"maxEdits": 1}}} for path in paths
    ]
    assert stages[1]["$project"]["highlights"] == {"$meta": "searchHighlights"}
    assert stages[1]["$project"]["_id"] == 0
    assert stages[2] == {"$limit": 20}
    assert stages[3]["$lookup"]["from"] == "discovery"


@pytest.mark.parametrize(
    ("field", "paths"),
    [
        ("creator", ["creator.name", "contributor.name"]),
        ("subject", ["keywords"]),
        ("funder", ["funding.funder.name"]),
        ("anything else", ["name", "description", "keywords", "creator.name"]),
    ],
)
def test_typeahead_field_selects_paths(field: str, paths: list[str]) -> None:
    search = build_typeahead_pipeline("wat", field, TUNING)[0]["$search"]
    assert [c["autocomplete"]["path"] for c in search["compound"]["should"]] == paths
    assert search["highlight"] == {"path": paths}


def test_to_json_safe_converts_object_ids() -> None:
    oid = ObjectId()
    result = to_json_safe(
        [{"_id": oid, "document": [{"_id": oid, "name": "x", "n": 1}], "when": None}]
    )
    assert result == [
        {"_id": str(oid), "document": [{"_id": str(oid), "name": "x", "n": 1}], "when": None}
    ]


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (datetime(2023, 1, 2, 3, 4, 5), "2023-01-02T03:04:05"),
        (datetime(2023, 1, 2, 3, 4, 5, 123000), "2023-01-02T03:04:05.123"),
        (datetime(2023, 1, 2, 3, 4, 5, tzinfo=UTC), "2023-01-02T03:04:05Z"),
        (datetime(2023, 1, 2, 3, 4, 5, 123000, tzinfo=UTC), "2023-01-02T03:04:05.123Z"),
    ],
)
def test_to_json_safe_formats_datetimes_like_django(value: datetime, expected: str) -> None:
    assert to_json_safe({"dateModified": [value]}) == {"dateModified": [expected]}
