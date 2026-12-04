"""Runtime configuration, read from environment variables (and a local .env file if present)."""

from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Slim HydroShare"
    port: int = 8080
    log_level: str = "info"
    # Directory with the built SPA. When unset or missing, only the API is served.
    static_dir: Path | None = None
    docs_enabled: bool = True

    # MongoDB Atlas. The connection URL is a secret and is never sent to the browser.
    atlas_connection_url: SecretStr | None = None
    atlas_db_name: str = "hydroshare"
    atlas_collection: str = "discovery"
    atlas_search_index: str = "fuzzy_search"

    # Search relevance tuning.
    search_relevance_score_threshold: float = 0.3
    search_fuzzy_min_term_length: int = 10
    search_boost_name: int = 5
    search_boost_phrase_name: int = 15
    search_boost_description: int = 3
    search_boost_phrase_description: int = 9
    search_boost_keywords: int = 3
    search_boost_phrase_keywords: int = 9
    search_boost_creator_name: int = 5
    search_boost_first_creator_name: int = 5
    search_boost_contributor_name: int = 5
    search_boost_creator_name_filter: int = 5
    search_boost_first_creator_name_filter: int = 5
    search_boost_contributor_name_filter: int = 4
    search_boost_keyword_filter: int = 3
    search_boost_funding_funder_name_filter: int = 3
    search_boost_date_published: int = 10

    def public_config(self) -> dict[str, str]:
        """The subset of settings sent to the browser as /config.json.

        Everything returned here is public. Add fields explicitly and never include secrets.
        """
        return {"appName": self.app_name}
