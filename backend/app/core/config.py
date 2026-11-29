from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ConvertX Backend"
    debug: bool = False

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/convertx"
    # Alembic upgrade head is idempotent. Disabled by tests, which create their own schema.
    run_db_migrations_on_startup: bool = True

    jwt_secret: str = "replace-with-a-long-random-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    flagsmith_mode: str = "mock"  # real | mock
    flagsmith_api_token: str = ""
    flagsmith_project_id: int = 0
    flagsmith_environment_key: str = ""
    flagsmith_environment_id: int = 0
    flagsmith_dashboard_url: str = "https://app.flagsmith.com"
    flagsmith_base_url: str = "https://api.flagsmith.com"

    llm_provider: str = "mock"  # ollama | mock
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_timeout_seconds: float = 120.0

    # Real image library (backend-only keys; never expose to frontend)
    unsplash_access_key: str = ""
    pexels_api_key: str = ""
    image_provider_timeout_seconds: float = 15.0
    upload_dir: str = "uploads"
    upload_max_bytes: int = 5 * 1024 * 1024


settings = Settings()
