from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://poultry:poultry@localhost:5432/poultry"
    jwt_secret: str = "dev-only-secret-change-me-in-production-0001"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    # Workers may stay offline for long periods; the refresh token is renewed on every sync.
    refresh_token_days: int = 30
    farm_timezone: str = "Asia/Makassar"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:4173"]
    # Where uploaded photos are stored (a Docker volume in docker-compose.yml).
    photo_dir: str = "data/photos"
    max_photo_bytes: int = 3 * 1024 * 1024
    # Photos are re-encoded to at most this many pixels on the long side.
    max_photo_side: int = 1600
    # Defaults for newly created farms (each farm stores its own values in the farms table).
    eggs_per_tray: int = 30
    egg_weight_g: int = 62
    feed_low_days: int = 7
    # UC1 Register Account: off by default; turn on only for demos/testing.
    registration_enabled: bool = False
    # Gemini API (UC5, UC6, UC11 — backend only, online only). Empty disables those features.
    gemini_api_key: str = ""
    gemini_model: str = ""
    gemini_timeout_seconds: int = 60
    # Weather (UC4)
    weather_provider: str = "open-meteo"


settings = Settings()
