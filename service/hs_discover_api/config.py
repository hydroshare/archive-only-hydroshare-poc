"""Runtime configuration, read from environment variables (and a local .env file if present)."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Slim HydroShare"
    port: int = 8080
    log_level: str = "info"
    # Directory with the built SPA. When unset or missing, only the API is served.
    static_dir: Path | None = None

    def public_config(self) -> dict[str, str]:
        """The subset of settings sent to the browser as /config.json.

        Everything returned here is public. Add fields explicitly and never include secrets.
        """
        return {"appName": self.app_name}
