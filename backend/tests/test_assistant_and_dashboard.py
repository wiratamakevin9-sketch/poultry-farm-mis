"""Tests for Phase 7: UC11 Farm Assistant (mocked Gemini) & UC12 Dashboard additions."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import gemini_client
from app.config import settings
from app.disease_ranker import DISCLAIMER_ID
from app.farm_time import farm_today
from app.models import (
    ChickenHouse,
    DailyRecord,
    DailyWeather,
    Farm,
    Flock,
    Role,
    Treatment,
    User,
)
from app.security import hash_password


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_assistant_owner_only_and_empty_key_503(client: TestClient, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    worker_h = _login(client, "pekerja1", "pekerja123")
    owner_h = _login(client, "pemilik", "pemilik123")

    assert client.post("/api/assistant/ask", headers=worker_h, json={"question": "Halo?"}).status_code == 403
    res = client.post("/api/assistant/ask", headers=owner_h, json={"question": "Berapa telur hari ini?"})
    assert res.status_code == 503
    assert "Fitur belum diaktifkan" in res.json()["detail"]


def test_assistant_citations_safety_and_farm_isolation(
    client: TestClient, db: Session, monkeypatch
):
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")
    owner_h = _login(client, "pemilik", "pemilik123")

    house = db.scalar(select(ChickenHouse).where(ChickenHouse.name == "Kandang 1"))
    assert house is not None
    flock = db.scalar(select(Flock).where(Flock.house_id == house.id, Flock.is_active.is_(True)))
    assert flock is not None
    owner = db.scalar(select(User).where(User.username == "pemilik"))
    assert owner is not None

    rec_id = uuid.uuid4()
    db.add(
        DailyRecord(
            id=rec_id,
            farm_id=house.farm_id,
            house_id=house.id,
            flock_id=flock.id,
            record_date=farm_today(),
            eggs_good=3900,
            eggs_cracked=10,
            eggs_dirty=5,
            eggs_rejected=5,
            feed_kg=Decimal("520.00"),
            dead=2,
            culled=0,
            notes="Baik",
            version=1,
            change_seq=1,
            created_by=owner.id,
            updated_by=owner.id,
            client_updated_at=datetime.now(timezone.utc),
        )
    )
    # Create a second farm with secret house name that must NEVER leak into Farm 1's prompt
    farm2 = Farm(name="Peternakan Rahasia")
    db.add(farm2)
    db.flush()
    db.add(ChickenHouse(farm_id=farm2.id, name="Kandang Rahasia 99", capacity=1000))
    db.add(
        User(
            farm_id=farm2.id,
            username="pemilik_rahasia",
            full_name="Pemilik Rahasia",
            password_hash=hash_password("secret123"),
            role=Role.OWNER,
        )
    )
    db.commit()

    seen_prompts: list[str] = []

    def fake_ask(prompt: str) -> tuple[str, str]:
        seen_prompts.append(prompt)
        return (f"Berdasarkan [REC:{rec_id}], Kandang 1 menghasilkan 3.920 telur.", "mock-gemini")

    monkeypatch.setattr(gemini_client, "generate_text_answer", fake_ask)

    # 1. Production question cites Farm 1 record and never contains Farm 2 data
    r1 = client.post(
        "/api/assistant/ask",
        headers=owner_h,
        json={"question": "Berapa telur Kandang 1 hari ini?"},
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert str(rec_id) in [c["id"] for c in b1["citations"]]
    assert "Kandang Rahasia 99" not in seen_prompts[0]
    assert "Peternakan Rahasia" not in seen_prompts[0]

    # 2. Health / dosage question ALWAYS enforces vet referral disclaimer
    r2 = client.post(
        "/api/assistant/ask",
        headers=owner_h,
        json={"question": "Ayam ngorok, berapa dosis antibiotik yang harus diberikan?"},
    )
    assert r2.status_code == 200
    assert DISCLAIMER_ID in r2.json()["answer"]

    # 3. History is isolated per farm
    h2 = _login(client, "pemilik_rahasia", "secret123")
    assert len(client.get("/api/assistant/history", headers=owner_h).json()) == 2
    assert client.get("/api/assistant/history", headers=h2).json() == []


def test_dashboard_alerts_includes_withdrawals_weather_and_model_info(
    client: TestClient, db: Session
):
    owner_h = _login(client, "pemilik", "pemilik123")
    house = db.scalar(select(ChickenHouse).where(ChickenHouse.name == "Kandang 1"))
    owner = db.scalar(select(User).where(User.username == "pemilik"))
    assert house is not None and owner is not None

    today = farm_today()
    db.add(
        Treatment(
            farm_id=house.farm_id,
            house_id=house.id,
            medicine_name="Obat Uji",
            dose="Sesuai resep drh",
            start_date=today,
            end_date=today,
            withdrawal_days=3,
            created_by=owner.id,
        )
    )
    db.add(
        DailyWeather(
            farm_id=house.farm_id,
            weather_date=today,
            temp_max_c=33.5,
            temp_min_c=25.0,
            humidity_pct=78.0,
            rain_mm=2.5,
        )
    )
    db.commit()

    res = client.get("/api/reports/alerts", headers=owner_h)
    assert res.status_code == 200
    body = res.json()
    assert len(body["active_withdrawals"]) == 1
    assert body["active_withdrawals"][0]["medicine_name"] == "Obat Uji"
    assert body["week_weather"]["max_temp_c"] == 33.5
    assert body["anomaly_model"]["version"] == "fallback-rules-v1"
