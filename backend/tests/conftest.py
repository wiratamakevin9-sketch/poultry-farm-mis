import os

# Tests use their own database so they never touch development data.
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://poultry:poultry@localhost:5432/poultry_test"
)

from collections.abc import Iterator

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from alembic import command
from app.db import SessionLocal, engine
from app.main import app
from app.seed import seed

TABLES = "assistant_logs, alert_followups, alerts, anomaly_models, voice_notes, notebook_drafts, biosecurity_activities, daily_weather, feed_batches, feed_purchases, egg_sales, buyers, stock_adjustments, egg_disposals, treatments, vaccination_schedules, photos, health_observations, sync_conflicts, daily_records, flocks, chicken_houses, users, farms"


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> None:
    _create_test_database()
    config = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    config.set_main_option(
        "script_location", os.path.join(os.path.dirname(__file__), "..", "alembic")
    )
    command.upgrade(config, "head")


def _create_test_database() -> None:
    """Create the test database on first run, so `pytest` works on a fresh clone."""
    url = make_url(os.environ["DATABASE_URL"])
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()


@pytest.fixture(autouse=True)
def clean_database(migrated_database: None) -> Iterator[None]:
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {TABLES} CASCADE"))
    with SessionLocal() as session:
        seed(session)
    yield


@pytest.fixture(autouse=True)
def photo_dir(tmp_path, monkeypatch) -> str:
    """Each test stores photos in its own temporary folder."""
    from app.config import settings

    folder = str(tmp_path / "photos")
    monkeypatch.setattr(settings, "photo_dir", folder)
    return folder


@pytest.fixture(autouse=True)
def mock_weather_no_network(monkeypatch) -> None:
    """Never make real Open-Meteo HTTP requests in automated tests."""
    from app import weather

    monkeypatch.setattr(weather, "fetch_open_meteo", lambda *args, **kwargs: None)


@pytest.fixture(autouse=True)
def block_real_gemini_calls(monkeypatch) -> None:
    """Never make real Gemini API calls in automated tests."""
    from app import gemini_client

    def _forbidden():
        raise AssertionError("Real Gemini API calls are forbidden in automated tests")

    monkeypatch.setattr(gemini_client, "_make_client", _forbidden)


@pytest.fixture
def db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def login(client: TestClient, username: str, password: str | None = None) -> dict:
    password = password or ("pemilik123" if username == "pemilik" else "pekerja123")
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def auth_headers(client: TestClient, username: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {login(client, username)['access_token']}"}


@pytest.fixture
def owner_headers(client: TestClient) -> dict[str, str]:
    return auth_headers(client, "pemilik")


@pytest.fixture
def worker_headers(client: TestClient) -> dict[str, str]:
    return auth_headers(client, "pekerja1")
