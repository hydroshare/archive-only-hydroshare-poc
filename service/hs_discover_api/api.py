"""The API endpoints. Only GET routes are defined (read-only service)."""

import logging
from typing import Annotated, Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from hs_discover_api.config import Settings
from hs_discover_api.mongo import Discovery
from hs_discover_api.search_query import (
    SearchQuery,
    SearchTuning,
    build_search_pipeline,
    build_typeahead_pipeline,
    to_json_safe,
)

logger = logging.getLogger(__name__)

SORT_BY_DESCRIPTION = (
    "Field to sort by. One of: viewCount, name, dateCreated, lastModified, creatorName, relevance. "
    "Defaults to lastModified, newest first."
)


def create_api_app(settings: Settings, discovery: Discovery) -> FastAPI:
    app = FastAPI(
        title="Slim HydroShare",
        description="Read-only search over the HydroShare discovery index.",
        docs_url="/api/docs" if settings.docs_enabled else None,
        openapi_url="/api/openapi.json" if settings.docs_enabled else None,
        redoc_url=None,
    )
    tuning = SearchTuning.from_settings(settings)

    @app.exception_handler(RequestValidationError)
    def invalid_request(_: Request, exc: RequestValidationError) -> JSONResponse:
        detail = "; ".join(f"{error['loc'][-1]}: {error['msg']}" for error in exc.errors())
        return JSONResponse({"detail": detail}, status_code=400)

    @app.get("/health", summary="Liveness check")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get(
        "/ready",
        summary="Readiness check",
        description="Checks that MongoDB Atlas can be reached.",
        responses={503: {"description": "Atlas cannot be reached."}},
    )
    def ready() -> JSONResponse:
        try:
            discovery.ping()
        except Exception:
            logger.warning("Atlas readiness check failed", exc_info=True)
            return JSONResponse({"status": "unavailable"}, status_code=503)
        return JSONResponse({"status": "ok"})

    @app.get("/config.json")
    def config() -> dict[str, str]:
        return settings.public_config()

    @app.get(
        "/api/search",
        summary="Search resources",
        response_description="The matching resources, as a list of results with their metadata",
        responses={
            400: {"description": "A parameter is invalid. The body is {'detail': message}."}
        },
    )
    def search(
        term: Annotated[str | None, Query(description="Search term")] = None,
        sortBy: Annotated[str | None, Query(description=SORT_BY_DESCRIPTION)] = None,
        order: Annotated[str | None, Query(description="Sort order: asc or desc")] = None,
        contentType: Annotated[
            list[str] | None, Query(description="Content type filter (repeat for several)")
        ] = None,
        providerName: Annotated[str | None, Query(description="Provider name filter")] = None,
        creatorName: Annotated[str | None, Query(description="Creator name filter")] = None,
        keyword: Annotated[str | None, Query(description="Keyword filter")] = None,
        dataCoverageStart: Annotated[
            int | None, Query(description="Data coverage start year filter")
        ] = None,
        dataCoverageEnd: Annotated[
            int | None, Query(description="Data coverage end year filter")
        ] = None,
        publishedStart: Annotated[
            int | None, Query(description="Published start year filter")
        ] = None,
        publishedEnd: Annotated[int | None, Query(description="Published end year filter")] = None,
        dateCreatedStart: Annotated[
            int | None, Query(description="Date created start year filter")
        ] = None,
        dateCreatedEnd: Annotated[
            int | None, Query(description="Date created end year filter")
        ] = None,
        dateModifiedStart: Annotated[
            int | None, Query(description="Date modified start year filter")
        ] = None,
        dateModifiedEnd: Annotated[
            int | None, Query(description="Date modified end year filter")
        ] = None,
        hasPartName: Annotated[str | None, Query(description="hasPart name filter")] = None,
        isPartOfName: Annotated[str | None, Query(description="isPartOf name filter")] = None,
        associatedMediaName: Annotated[
            str | None, Query(description="associatedMedia name filter")
        ] = None,
        fundingGrantName: Annotated[
            str | None, Query(description="Funding grant name filter")
        ] = None,
        fundingFunderName: Annotated[
            str | None, Query(description="Funding funder name filter")
        ] = None,
        creativeWorkStatus: Annotated[
            list[str] | None, Query(description="Creative work status filter (repeat for several)")
        ] = None,
        pageNumber: Annotated[int, Query(description="Page number")] = 1,
        pageSize: Annotated[int, Query(description="Page size")] = 20,
        paginationToken: Annotated[
            str | None, Query(description="Pagination token from the previous response")
        ] = None,
    ) -> JSONResponse:
        try:
            query = SearchQuery(
                term=term,
                sortBy=sortBy,
                order=order,
                contentType=contentType,
                providerName=providerName,
                creatorName=creatorName,
                keyword=keyword,
                dataCoverageStart=dataCoverageStart,
                dataCoverageEnd=dataCoverageEnd,
                publishedStart=publishedStart,
                publishedEnd=publishedEnd,
                dateCreatedStart=dateCreatedStart,
                dateCreatedEnd=dateCreatedEnd,
                dateModifiedStart=dateModifiedStart,
                dateModifiedEnd=dateModifiedEnd,
                hasPartName=hasPartName,
                isPartOfName=isPartOfName,
                associatedMediaName=associatedMediaName,
                fundingGrantName=fundingGrantName,
                fundingFunderName=fundingFunderName,
                creativeWorkStatus=creativeWorkStatus,
                pageNumber=pageNumber,
                pageSize=pageSize,
                paginationToken=paginationToken,
            )
        except ValidationError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        result = discovery.aggregate(build_search_pipeline(query, tuning))
        return JSONResponse(to_json_safe(result))

    @app.get(
        "/api/typeahead",
        summary="Typeahead suggestions",
        response_description="The matching resources, as a list of results",
    )
    def typeahead(
        term: Annotated[str, Query(description="Search term")] = "",
        field: Annotated[
            str, Query(description="Field to search: creator, subject or funder. Default: any.")
        ] = "term",
    ) -> JSONResponse:
        pipeline = build_typeahead_pipeline(term.strip(), field.strip(), tuning)
        result: list[dict[str, Any]] = discovery.aggregate(pipeline)
        return JSONResponse(to_json_safe(result))

    return app
