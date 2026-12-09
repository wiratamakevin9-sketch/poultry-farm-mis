"""Tests for Phase 5: UC7 anomaly model training/export and UC8 anomaly detection."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
from pathlib import Path
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.anomaly import evaluate_anomaly
from app.models import Alert, ChickenHouse, DailyRecord, Farm, Flock, Role, User
from app.security import hash_password
from app.farm_time import farm_today
from ml.synthetic import generate_synthetic_farm_data
from ml.train_anomaly import run_comparison

VECTORS_PATH = Path(__file__).resolve().parents[1] / "ml" / "anomaly_vectors.json"


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_shared_anomaly_vectors_match_expected():
    spec = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))
    model = spec["model"]
    for case in spec["cases"]:
        res = evaluate_anomaly(
            case["record"],
            case["history"],
            model if case["use_model"] else None,
        )
        assert res["triggered"] is case["expected"]["triggered"], case["name"]
        assert res["severity"] == case["expected"]["severity"], case["name"]
        assert res["changes"] == case["expected"]["changes"], case["name"]


def test_synthetic_training_pipeline_produces_compact_model():
    df = generate_synthetic_farm_data(n_houses=2, days_per_house=60, seed=7)
    assert (df["data_origin"] == "SYNTHETIC").all()
    model_json, rz_metrics, iso_metrics = run_comparison(df)
    encoded = json.dumps(model_json).encode("utf-8")
    assert len(encoded) < 100 * 1024
    assert "recall" in rz_metrics and "recall" in iso_metrics


def test_owner_retrain_and_worker_download_model(client: TestClient):
    owner_h = _login(client, "pemilik", "pemilik123")
    worker_h = _login(client, "pekerja1", "pekerja123")

    # Worker cannot trigger retrain
    assert client.post("/api/models/anomaly/retrain", headers=worker_h).status_code == 403

    # Owner retrains model from seeded records
    retrained = client.post("/api/models/anomaly/retrain", headers=owner_h)
    assert retrained.status_code == 200
    body = retrained.json()
    assert body["version"].startswith("farm-rz-")
    assert len(json.dumps(body["model"]).encode("utf-8")) < 100 * 1024

    # Worker downloads the latest model
    latest = client.get("/api/models/anomaly/latest", headers=worker_h)
    assert latest.status_code == 200
    assert latest.json()["version"] == body["version"]


def test_sync_push_creates_deduplicated_alert_and_isolates_farms(
    client: TestClient, db: Session
):
    worker_h = _login(client, "pekerja1", "pekerja123")
    owner_h = _login(client, "pemilik", "pemilik123")

    house = db.scalar(select(ChickenHouse).where(ChickenHouse.name == "Kandang 1"))
    assert house is not None
    flock = db.scalar(
        select(Flock).where(Flock.house_id == house.id, Flock.is_active.is_(True))
    )
    assert flock is not None
    worker = db.scalar(select(User).where(User.username == "pekerja1"))
    assert worker is not None

    # Seed 4 normal recent days (~80% HDP) so rolling baseline exists
    today_date = farm_today()
    for offset in range(1, 5):
        db.add(
            DailyRecord(
                id=uuid.uuid4(),
                farm_id=house.farm_id,
                house_id=house.id,
                flock_id=flock.id,
                record_date=today_date - timedelta(days=offset),
                eggs_good=3950,
                eggs_cracked=15,
                eggs_dirty=10,
                eggs_rejected=5,
                feed_kg=Decimal("540.00"),
                dead=1,
                culled=0,
                notes="Normal",
                version=1,
                change_seq=offset,
                created_by=worker.id,
                updated_by=worker.id,
                client_updated_at=datetime.now(timezone.utc),
            )
        )
    db.commit()

    rec_id = str(uuid.uuid4())
    today = today_date.isoformat()
    now_iso = datetime.now(timezone.utc).isoformat()

    # Push a big HDP drop (eggs_good = 1500 vs ~3900 expected -> ~30% HDP vs ~80% HDP)
    payload = {
        "records": [
            {
                "id": rec_id,
                "house_id": str(house.id),
                "record_date": today,
                "eggs_good": 1500,
                "eggs_cracked": 10,
                "eggs_dirty": 5,
                "eggs_rejected": 5,
                "feed_kg": 540.0,
                "dead": 1,
                "culled": 0,
                "notes": "Drop besar",
                "base_version": 0,
                "client_updated_at": now_iso,
            }
        ]
    }
    r1 = client.post("/api/sync/push", headers=worker_h, json=payload)
    assert r1.status_code == 200
    assert r1.json()["results"][0]["status"] == "accepted"

    # Re-push same record idempotently -> still exactly ONE alert for this record_id
    r2 = client.post("/api/sync/push", headers=worker_h, json=payload)
    assert r2.status_code == 200
    alerts = client.get("/api/alerts", headers=owner_h).json()
    matching = [a for a in alerts if a["record_id"] == rec_id]
    assert len(matching) == 1
    assert matching[0]["severity"] == "CRITICAL"
    assert "HDP_DROP" in matching[0]["changes"]

    # Second farm cannot see Farm 1's alerts
    farm2 = Farm(name="Peternakan Kedua")
    db.add(farm2)
    db.flush()
    owner2 = User(
        farm_id=farm2.id,
        username="pemilik2",
        full_name="Pemilik 2",
        password_hash=hash_password("secret123"),
        role=Role.OWNER,
    )
    db.add(owner2)
    db.commit()
    owner2_h = _login(client, "pemilik2", "secret123")
    assert client.get("/api/alerts", headers=owner2_h).json() == []
