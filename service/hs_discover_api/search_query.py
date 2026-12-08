"""Builds the MongoDB Atlas Search pipelines for search and typeahead.

Ported from hs_rest_api/discovery_atlas.py in https://github.com/hydroshare/hydroshare
(branch develop, commit 4529dc3c4).
The pipelines are the same as the Django application's, so the two
services return matching results. The Django-specific parts (settings, request and
response objects, swagger decorators) are replaced by SearchTuning.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Self

from bson import ObjectId
from pydantic import (
    BaseModel,
    ValidationInfo,
    field_validator,
    model_validator,
)

from hs_discover_api.config import Settings

Pipeline = list[dict[str, Any]]

YEAR_FIELDS = (
    "dataCoverageStart",
    "dataCoverageEnd",
    "publishedStart",
    "publishedEnd",
    "dateCreatedStart",
    "dateCreatedEnd",
    "dateModifiedStart",
    "dateModifiedEnd",
)


@dataclass(frozen=True)
class SearchTuning:
    """Where to search and how to rank. Built once from Settings."""

    index_name: str
    collection_name: str
    relevance_score_threshold: float
    fuzzy_min_term_length: int
    boost_name: int
    boost_phrase_name: int
    boost_description: int
    boost_phrase_description: int
    boost_keywords: int
    boost_phrase_keywords: int
    boost_creator_name: int
    boost_first_creator_name: int
    boost_contributor_name: int
    boost_creator_name_filter: int
    boost_first_creator_name_filter: int
    boost_contributor_name_filter: int
    boost_keyword_filter: int
    boost_funding_funder_name_filter: int
    boost_date_published: int

    @classmethod
    def from_settings(cls, settings: Settings) -> Self:
        return cls(
            index_name=settings.atlas_search_index,
            collection_name=settings.atlas_collection,
            relevance_score_threshold=settings.search_relevance_score_threshold,
            fuzzy_min_term_length=settings.search_fuzzy_min_term_length,
            boost_name=settings.search_boost_name,
            boost_phrase_name=settings.search_boost_phrase_name,
            boost_description=settings.search_boost_description,
            boost_phrase_description=settings.search_boost_phrase_description,
            boost_keywords=settings.search_boost_keywords,
            boost_phrase_keywords=settings.search_boost_phrase_keywords,
            boost_creator_name=settings.search_boost_creator_name,
            boost_first_creator_name=settings.search_boost_first_creator_name,
            boost_contributor_name=settings.search_boost_contributor_name,
            boost_creator_name_filter=settings.search_boost_creator_name_filter,
            boost_first_creator_name_filter=settings.search_boost_first_creator_name_filter,
            boost_contributor_name_filter=settings.search_boost_contributor_name_filter,
            boost_keyword_filter=settings.search_boost_keyword_filter,
            boost_funding_funder_name_filter=settings.search_boost_funding_funder_name_filter,
            boost_date_published=settings.search_boost_date_published,
        )


class SearchQuery(BaseModel):
    term: str | None = None
    sortBy: str | None = None
    order: str | None = None
    contentType: list[str] | None = []
    providerName: str | None = None
    creatorName: str | None = None
    keyword: str | None = None
    dataCoverageStart: int | None = None
    dataCoverageEnd: int | None = None
    publishedStart: int | None = None
    publishedEnd: int | None = None
    dateCreatedStart: int | None = None
    dateCreatedEnd: int | None = None
    dateModifiedStart: int | None = None
    dateModifiedEnd: int | None = None
    hasPartName: str | None = None
    isPartOfName: str | None = None
    associatedMediaName: str | None = None
    fundingGrantName: str | None = None
    fundingFunderName: str | None = None
    creativeWorkStatus: list[str] | None = []
    pageNumber: int = 1
    pageSize: int = 20
    paginationToken: str | None = None

    @field_validator("*")
    @classmethod
    def empty_str_to_none(cls, v: Any, info: ValidationInfo) -> Any:
        if info.field_name == "term" and v:
            return v.strip()

        # Don't convert empty strings to None for list fields like contentType/creativeWorkStatus
        if info.field_name in ["contentType", "creativeWorkStatus"]:
            return v

        if isinstance(v, str) and v.strip() == "":
            return None
        return v

    @field_validator("contentType", "creativeWorkStatus")
    @classmethod
    def validate_list_type_fields(cls, v: Any) -> list[str]:
        """Ensure contentType/creativeWorkStatus is always a list and filter out empty strings"""
        if v is None:
            return []
        if isinstance(v, str):
            return [v.strip()] if v.strip() else []
        if isinstance(v, list):
            return [item.strip() for item in v if isinstance(item, str) and item.strip()]
        return []

    @field_validator(*YEAR_FIELDS)
    @classmethod
    def validate_year(cls, v: int | None, info: ValidationInfo) -> int | None:
        if v is None:
            return v
        try:
            datetime(v, 1, 1)
        except ValueError:
            raise ValueError(f"{info.field_name} is not a valid year") from None

        return v

    @model_validator(mode="after")
    def validate_date_range(self) -> Self:
        if (
            self.dataCoverageStart
            and self.dataCoverageEnd
            and self.dataCoverageEnd < self.dataCoverageStart
        ):
            raise ValueError("dataCoverageEnd must be greater or equal to dataCoverageStart")
        if self.publishedStart and self.publishedEnd and self.publishedEnd < self.publishedStart:
            raise ValueError("publishedEnd must be greater or equal to publishedStart")
        if (
            self.dateCreatedStart
            and self.dateCreatedEnd
            and self.dateCreatedEnd < self.dateCreatedStart
        ):
            raise ValueError("dateCreatedEnd must be greater or equal to dateCreatedStart")
        if (
            self.dateModifiedStart
            and self.dateModifiedEnd
            and self.dateModifiedEnd < self.dateModifiedStart
        ):
            raise ValueError("dateModifiedEnd must be greater or equal to dateModifiedStart")
        return self

    @field_validator("pageNumber", "pageSize")
    @classmethod
    def validate_page(cls, v: int, info: ValidationInfo) -> int:
        if v <= 0:
            raise ValueError(f"{info.field_name} must be greater than 0")
        return v

    @property
    def _filters(self) -> list[dict[str, Any]]:
        filters: list[dict[str, Any]] = []

        # filter out aggregation type documents (they have no value for dateCreated)
        filters.append(
            {"compound": {"mustNot": [{"equals": {"path": "dateCreated", "value": None}}]}}
        )

        date_filters: list[dict[str, Any]] = []

        # Combine each date range into single filter objects
        for start_field, end_field, path in [
            (self.publishedStart, self.publishedEnd, "datePublished"),
            (self.dateCreatedStart, self.dateCreatedEnd, "dateCreated"),
            (self.dateModifiedStart, self.dateModifiedEnd, "dateModified"),
        ]:
            if start_field or end_field:
                range_filter: dict[str, Any] = {"path": path}
                if start_field:
                    range_filter["gte"] = datetime(start_field, 1, 1)
                if end_field:
                    range_filter["lt"] = datetime(end_field + 1, 1, 1)
                date_filters.append({"range": range_filter})

        if self.dataCoverageStart:
            date_filters.append(
                {
                    "range": {
                        "path": "temporalCoverage.startDate",
                        "gte": datetime(self.dataCoverageStart, 1, 1),
                    }
                }
            )
        if self.dataCoverageEnd:
            date_filters.append(
                {
                    "range": {
                        "path": "temporalCoverage.endDate",
                        "lt": datetime(self.dataCoverageEnd + 1, 1, 1),
                    }
                }
            )

        filters.extend(date_filters)
        filters.append({"term": {"path": "@type", "query": "ScientificDataset"}})

        return filters

    def _autocomplete_query(
        self, query: str, path: str, tuning: SearchTuning, score: int | None = None
    ) -> dict[str, Any]:
        autocomplete: dict[str, Any] = {"query": query, "path": path}

        if query and query == self.term and self._use_fuzzy_for_search_term(tuning):
            autocomplete["fuzzy"] = {"maxEdits": 1}

        if score is not None:
            autocomplete["score"] = {"boost": {"value": score}}

        return autocomplete

    def _use_fuzzy_for_search_term(self, tuning: SearchTuning) -> bool:
        term_length = len(self.term.strip()) if self.term else 0
        return term_length >= tuning.fuzzy_min_term_length

    def _must(self, tuning: SearchTuning) -> list[dict[str, Any]]:
        must: list[dict[str, Any]] = []

        # The term is searched for in name, description, keywords and creator names
        if self.term:
            term = self.term
            boosts = [
                ("name", tuning.boost_name),
                ("description", tuning.boost_description),
                ("keywords", tuning.boost_keywords),
                ("creator.name", tuning.boost_creator_name),
                ("first_creator.name", tuning.boost_first_creator_name),
                ("contributor.name", tuning.boost_contributor_name),
            ]
            must.append(
                {
                    "compound": {
                        "should": [
                            {"autocomplete": self._autocomplete_query(term, path, tuning, boost)}
                            for path, boost in boosts
                        ]
                    }
                }
            )

        if self.contentType and len(self.contentType) > 0:
            # Use exact term matching for each content type to ensure precise filtering.
            # Check both 'additionalType' (single value) and 'content_types' (array) fields.
            content_type_conditions: list[dict[str, Any]] = []
            for content_type in self.contentType:
                content_type_conditions.append(
                    {"term": {"path": "additionalType", "query": content_type}}
                )
                content_type_conditions.append(
                    {"term": {"path": "content_types", "query": content_type}}
                )
            must.append({"compound": {"should": content_type_conditions}})
        if self.creatorName:
            must.append(
                {"text": {"path": ["creator.name", "contributor.name"], "query": self.creatorName}}
            )
        if self.keyword:
            must.append({"text": {"path": "keywords", "query": self.keyword}})
        if self.providerName:
            must.append({"text": {"path": "provider.name", "query": self.providerName}})
        if self.hasPartName:
            must.append({"text": {"path": "hasPart.name", "query": self.hasPartName}})
        if self.isPartOfName:
            must.append({"text": {"path": "isPartOf.name", "query": self.isPartOfName}})
        if self.associatedMediaName:
            must.append(
                {"text": {"path": "associatedMedia.name", "query": self.associatedMediaName}}
            )
        if self.fundingGrantName:
            must.append({"text": {"path": "funding.name", "query": self.fundingGrantName}})
        if self.fundingFunderName:
            must.append({"text": {"path": "funding.funder.name", "query": self.fundingFunderName}})
        if self.creativeWorkStatus and len(self.creativeWorkStatus) > 0:
            # Use exact term matching for each creative work status on both possible paths
            status_conditions: list[dict[str, Any]] = [
                {
                    "compound": {
                        "should": [
                            {"term": {"path": "creativeWorkStatus", "query": status}},
                            {"term": {"path": "creativeWorkStatus.name", "query": status}},
                        ]
                    }
                }
                for status in self.creativeWorkStatus
            ]
            if len(status_conditions) == 1:
                must.append(status_conditions[0])
            else:
                must.append({"compound": {"should": status_conditions}})
        return must

    def stages(self, tuning: SearchTuning) -> Pipeline:
        highlight_paths = ["name", "description", "keywords", "creator.name", "contributor.name"]
        stages: Pipeline = []
        should: list[dict[str, Any]] = []
        compound: dict[str, Any] = {
            "filter": self._filters,
            "must": self._must(tuning),
            "should": should,
        }

        # Boost documents with exact phrase matches on the term in name, description and keywords
        if self.term and len(self.term.split()) > 1:
            should.extend(
                [
                    {
                        "phrase": {
                            "query": self.term,
                            "path": "name",
                            "score": {"boost": {"value": tuning.boost_phrase_name}},
                        }
                    },
                    {
                        "phrase": {
                            "query": self.term,
                            "path": "description",
                            "score": {"boost": {"value": tuning.boost_phrase_description}},
                        }
                    },
                    {
                        "phrase": {
                            "query": self.term,
                            "path": "keywords",
                            "score": {"boost": {"value": tuning.boost_phrase_keywords}},
                        }
                    },
                ]
            )

        # Dedicated input filters boost the score further if matched.
        if self.creatorName:
            # Matching `creator.name` has a slightly higher score than matching `contributor.name`
            for path, boost in [
                ("creator.name", tuning.boost_creator_name_filter),
                ("first_creator.name", tuning.boost_first_creator_name_filter),
                ("contributor.name", tuning.boost_contributor_name_filter),
            ]:
                should.append(self._filter_boost(self.creatorName, path, boost))

        if self.keyword:
            should.append(self._filter_boost(self.keyword, "keywords", tuning.boost_keyword_filter))

        if self.fundingFunderName:
            should.append(
                self._filter_boost(
                    self.fundingFunderName,
                    "funding.funder.name",
                    tuning.boost_funding_funder_name_filter,
                )
            )

        should.append(
            {
                "range": {
                    "path": "datePublished",
                    "gte": datetime.min,
                    "score": {"boost": {"value": tuning.boost_date_published}},
                }
            }
        )

        search: dict[str, Any] = {
            "index": tuning.index_name,
            "compound": compound,
            "highlight": {"path": highlight_paths},
            "concurrent": True,
            "returnStoredSource": True,
        }

        if self.paginationToken:
            search["searchAfter"] = self.paginationToken

        order = 1 if self.order == "asc" else -1

        # These sorts can occur inside the $search stage.
        # MongoDB Atlas uses score order by default, so don't set a sort when the sort is relevance.
        if self.sortBy == "relevance":
            pass
        elif self.sortBy == "name":
            search["sort"] = {"name": order}
        elif self.sortBy == "dateCreated":
            search["sort"] = {"dateCreated": order}
        elif self.sortBy == "lastModified":
            search["sort"] = {"dateModified": order}
        elif self.sortBy == "creatorName":
            search["sort"] = {"first_creator.name": order}
        elif self.sortBy == "viewCount":
            search["sort"] = {"viewCount": order}
        # If no sort is provided, default to sort by dateModified descending.
        elif self.sortBy is None:
            search["sort"] = {"dateModified": -1}

        stages.append({"$search": search})

        stages.append(
            {
                "$set": {
                    "score": {"$meta": "searchScore"},
                    "highlights": {"$meta": "searchHighlights"},
                    "paginationToken": {"$meta": "searchSequenceToken"},
                }
            }
        )

        if self.term or self.creatorName or self.keyword:
            # get only results which meet minimum relevance score threshold
            stages.append({"$match": {"score": {"$gt": tuning.relevance_score_threshold}}})

        return stages

    @staticmethod
    def _filter_boost(query: str, path: str, boost: int) -> dict[str, Any]:
        return {
            "autocomplete": {
                "query": query,
                "path": path,
                "fuzzy": {"maxEdits": 1},
                "score": {"boost": {"value": boost}},
            }
        }


def build_search_pipeline(query: SearchQuery, tuning: SearchTuning) -> Pipeline:
    """The complete search pipeline: the $search stages, paging, and the document lookup."""
    stages = query.stages(tuning)
    if not query.paginationToken:
        stages.append({"$skip": (query.pageNumber - 1) * query.pageSize})
    stages.append({"$limit": query.pageSize})
    stages.append(_lookup_stage(tuning))
    return stages


def build_typeahead_pipeline(term: str, field: str, tuning: SearchTuning) -> Pipeline:
    search_paths = ["name", "description", "keywords", "creator.name"]

    if field == "creator":
        search_paths = ["creator.name", "contributor.name"]
    elif field == "subject":
        search_paths = ["keywords"]
    elif field == "funder":
        search_paths = ["funding.funder.name"]

    should = [
        {"autocomplete": {"query": term, "path": path, "fuzzy": {"maxEdits": 1}}}
        for path in search_paths
    ]

    return [
        {
            "$search": {
                "index": tuning.index_name,
                "compound": {"should": should},
                "highlight": {"path": search_paths},
                "concurrent": True,
                "returnStoredSource": True,
            }
        },
        {
            "$project": {
                "name": 1,
                "description": 1,
                "keywords": 1,
                "creator": 1,
                "contributor": 1,
                "funding": 1,
                "highlights": {"$meta": "searchHighlights"},
                "_id": 0,
            }
        },
        {"$limit": 20},
        _lookup_stage(tuning),
    ]


def _lookup_stage(tuning: SearchTuning) -> dict[str, Any]:
    return {
        "$lookup": {
            "from": tuning.collection_name,
            "localField": "_id",
            "foreignField": "_id",
            "as": "document",
        }
    }


def to_json_safe(obj: Any) -> Any:
    """Convert a MongoDB result, recursively, to values that can be sent as JSON.

    ObjectId values become strings. Datetimes are formatted the way Django's JSON encoder does it
    (milliseconds, and Z for UTC), so the response text matches the Django endpoint.
    """
    if isinstance(obj, list):
        return [to_json_safe(item) for item in obj]
    if isinstance(obj, dict):
        return {k: to_json_safe(v) for k, v in obj.items()}
    if isinstance(obj, ObjectId):
        return str(obj)
    if isinstance(obj, datetime):
        text = obj.isoformat()
        if obj.microsecond:
            text = text[:23] + text[26:]
        return text.removesuffix("+00:00") + "Z" if text.endswith("+00:00") else text
    return obj
