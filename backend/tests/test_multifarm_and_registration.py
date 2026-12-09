"""Phase 1 tests: UC1 Register Account, UC3 Manage Farm, per-farm settings, and farm isolation."""

import io
import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.farm_time import farm_today
from app.models import ChickenHouse, Farm, User

TODAY = farm_today().isoformat()


def _jpeg_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (80, 60), color=(200, 150, 100)).save(buf, format="JPEG")
    return buf.getvalue()


def _register_farm(
    client: TestClient,
    monkeypatch,
    username: str = "owner_b",
    farm_name: str = "Peternakan Maju Jaya",
    owner_name: str = "Pak Made",
) -> tuple[dict, dict[str, str]]:
    monkeypatch.setattr(settings, "registration_enabled", True)
    res = client.post(
        "/api/auth/register",
        json={
            "owner_name": owner_name,
            "username": username,
            "password": "password123",
            "farm_name": farm_name,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body, {"Authorization": f"Bearer {body['access_token']}"}


def test_registration_disabled_by_default(client: TestClient, monkeypatch) -> None:
    monkeypatch.setattr(settings, "registration_enabled", False)
    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json() == {"registration_enabled": False}

    res = client.post(
        "/api/auth/register",
        json={
            "owner_name": "Pak Made",
            "username": "owner_b",
            "password": "password123",
            "farm_name": "Peternakan B",
        },
    )
    assert res.status_code == 403
    assert "dinonaktifkan" in res.json()["detail"].lower()


def test_registration_creates_farm_and_owner_and_logs_in(
    client: TestClient, monkeypatch, db: Session
) -> None:
    body, headers_b = _register_farm(client, monkeypatch)
    assert body["user"]["role"] == "OWNER"
    assert body["user"]["farm_name"] == "Peternakan Maju Jaya"
    assert body["access_token"] and body["refresh_token"]

    # Auth config reflects enabled flag
    assert client.get("/api/auth/config").json() == {"registration_enabled": True}

    # Farm profile is populated with defaults
    farm = client.get("/api/farm", headers=headers_b).json()
    assert farm["name"] == "Peternakan Maju Jaya"
    assert farm["egg_weight_g"] == 62
    assert farm["eggs_per_tray"] == 30
    assert farm["feed_low_days"] == 7

    # Password is argon2 hashed
    user = db.scalar(select(User).where(User.username == "owner_b"))
    assert user.password_hash.startswith("$argon2")

    # Duplicate username rejected with Indonesian message
    dup = client.post(
        "/api/auth/register",
        json={
            "owner_name": "Other",
            "username": "owner_b",
            "password": "password123",
            "farm_name": "Peternakan C",
        },
    )
    assert dup.status_code == 409
    assert "Username sudah dipakai" in dup.json()["detail"]

    # Password < 8 chars rejected
    short = client.post(
        "/api/auth/register",
        json={
            "owner_name": "Other",
            "username": "owner_short",
            "password": "1234567",
            "farm_name": "Peternakan C",
        },
    )
    assert short.status_code == 422


def test_farm_profile_and_per_farm_settings(
    client: TestClient, owner_headers: dict, worker_headers: dict, monkeypatch
) -> None:
    # Worker cannot edit farm profile
    assert (
        client.patch("/api/farm", headers=worker_headers, json={"name": "Hack"}).status_code == 403
    )

    # Owner updates farm A settings (eggs_per_tray=24, egg_weight_g=70, feed_low_days=14)
    updated = client.patch(
        "/api/farm",
        headers=owner_headers,
        json={
            "name": "Beneng Bahagia Klungkung",
            "address": "Desa Getakan, Klungkung",
            "latitude": -8.5361,
            "longitude": 115.4022,
            "egg_weight_g": 70,
            "eggs_per_tray": 24,
            "feed_low_days": 14,
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["egg_weight_g"] == 70
    assert updated.json()["eggs_per_tray"] == 24
    assert updated.json()["feed_low_days"] == 14

    # Sync pull reads eggs_per_tray from the farm
    pull = client.get("/api/sync/pull", headers=worker_headers).json()
    assert pull["eggs_per_tray"] == 24

    # Egg stock & weekly report read egg_weight_g from the farm
    assert client.get("/api/stock/eggs", headers=owner_headers).json()["egg_weight_g"] == 70
    assert client.get("/api/reports/weekly", headers=owner_headers).json()["egg_weight_g"] == 70

    # Farm B keeps its own default settings (62 g / 30 per tray)
    _, headers_b = _register_farm(client, monkeypatch)
    assert client.get("/api/stock/eggs", headers=headers_b).json()["egg_weight_g"] == 62
    assert client.get("/api/sync/pull", headers=headers_b).json()["eggs_per_tray"] == 30


def test_same_house_and_buyer_name_allowed_in_different_farms(
    client: TestClient, owner_headers: dict, monkeypatch
) -> None:
    _, headers_b = _register_farm(client, monkeypatch)
    # Farm A already has "Kandang 1"; Farm B can also create "Kandang 1"
    h_b = client.post(
        "/api/houses", headers=headers_b, json={"name": "Kandang 1", "capacity": 2000}
    )
    assert h_b.status_code == 201

    # Both farms can create buyer "Toko Sari"
    assert client.post("/api/buyers", headers=owner_headers, json={"name": "Toko Sari"}).status_code == 201
    assert client.post("/api/buyers", headers=headers_b, json={"name": "Toko Sari"}).status_code == 201


def test_complete_cross_farm_isolation(
    client: TestClient, owner_headers: dict, worker_headers: dict, monkeypatch
) -> None:
    """Farm B owner/worker must never read or modify Farm A's records, photos, PDFs, reports, sync."""
    # Seed activity on Farm A
    house_a = client.get("/api/houses", headers=owner_headers).json()[0]
    rec_id = str(uuid.uuid4())
    push_a = client.post(
        "/api/sync/push",
        headers=worker_headers,
        json={
            "records": [
                {
                    "id": rec_id,
                    "house_id": house_a["id"],
                    "record_date": TODAY,
                    "eggs_good": 4000,
                    "eggs_cracked": 10,
                    "eggs_rejected": 5,
                    "eggs_dirty": 5,
                    "feed_kg": 500,
                    "water_liters": None,
                    "dead": 1,
                    "culled": 0,
                    "notes": "Rahasia Farm A",
                    "base_version": 0,
                    "client_updated_at": datetime.now(UTC).isoformat(),
                }
            ]
        },
    )
    assert push_a.json()["results"][0]["status"] == "accepted"

    # Health observation + photo on Farm A
    obs_id = str(uuid.uuid4())
    obs_push = client.post(
        "/api/sync/observations",
        headers=worker_headers,
        json={
            "observations": [
                {
                    "id": obs_id,
                    "house_id": house_a["id"],
                    "observed_at": datetime.now(UTC).isoformat(),
                    "symptoms": ["LETHARGIC"],
                    "other_symptoms": "",
                    "affected_count": 5,
                    "notes": "Farm A health note",
                }
            ]
        },
    )
    assert obs_push.json()["results"][0]["status"] == "accepted"

    photo_id = str(uuid.uuid4())
    up = client.put(
        f"/api/photos/{photo_id}",
        headers=worker_headers,
        data={
            "kind": "HEALTH",
            "house_id": house_a["id"],
            "taken_at": datetime.now(UTC).isoformat(),
            "observation_id": obs_id,
        },
        files={"file": ("sick.jpg", _jpeg_bytes(), "image/jpeg")},
    )
    assert up.status_code == 201

    vacc_a = client.post(
        "/api/vaccinations",
        headers=owner_headers,
        json={
            "house_id": house_a["id"],
            "scheduled_date": TODAY,
            "vaccine_name": "ND-IB",
            "method": "DRINKING_WATER",
        },
    ).json()
    treat_a = client.post(
        "/api/treatments",
        headers=owner_headers,
        json={
            "house_id": house_a["id"],
            "medicine_name": "Obat A",
            "start_date": TODAY,
            "end_date": TODAY,
            "withdrawal_days": 3,
        },
    ).json()
    buyer_a = client.post("/api/buyers", headers=owner_headers, json={"name": "Pembeli A"}).json()
    client.post(
        "/api/stock/feed/purchases",
        headers=owner_headers,
        json={"purchase_date": TODAY, "quantity_kg": 1000, "supplier": "Pemasok A"},
    )

    # Create Farm B with an owner and a worker
    _, owner_b = _register_farm(client, monkeypatch)
    client.post(
        "/api/users",
        headers=owner_b,
        json={
            "username": "pekerja_b",
            "full_name": "Pekerja B",
            "password": "password123",
            "role": "WORKER",
        },
    )
    worker_b = {
        "Authorization": f"Bearer {client.post('/api/auth/login', json={'username': 'pekerja_b', 'password': 'password123'}).json()['access_token']}"
    }

    # Farm B sees NONE of Farm A's lists or sync pull
    assert client.get("/api/houses", headers=owner_b).json() == []
    assert client.get("/api/records", headers=owner_b).json() == []
    assert client.get("/api/health-observations", headers=owner_b).json() == []
    assert client.get("/api/health-observations/summary", headers=owner_b).json()["new_count"] == 0
    assert client.get("/api/photos", headers=owner_b).json() == []
    assert client.get("/api/vaccinations", headers=owner_b).json() == []
    assert client.get("/api/treatments", headers=owner_b).json() == []
    assert client.get("/api/buyers", headers=owner_b).json() == []
    assert client.get("/api/sales", headers=owner_b).json() == []
    assert client.get("/api/reports/weekly", headers=owner_b).json()["rows"] == []
    assert float(client.get("/api/stock/feed", headers=owner_b).json()["stock_kg"]) == 0.0
    pull_b = client.get("/api/sync/pull", headers=worker_b).json()
    assert pull_b["records"] == []
    assert pull_b["houses"] == []
    assert pull_b["vaccinations"] == []
    assert pull_b["treatments_today"] == []

    # Direct ID access across farms is blocked (404 / rejected)
    assert client.delete(f"/api/records/{rec_id}", headers=owner_b).status_code == 404
    assert client.get(f"/api/health-observations/{obs_id}", headers=owner_b).status_code == 404
    assert client.get(f"/api/health-observations/{obs_id}/pdf", headers=owner_b).status_code == 404
    assert client.get(f"/api/photos/{photo_id}/file", headers=owner_b).status_code == 404
    assert client.get(f"/api/photos/{photo_id}/file", headers=worker_b).status_code == 404
    assert client.patch(f"/api/houses/{house_a['id']}", headers=owner_b, json={"capacity": 1}).status_code == 404
    assert client.delete(f"/api/vaccinations/{vacc_a['id']}", headers=owner_b).status_code == 404
    assert client.delete(f"/api/treatments/{treat_a['id']}", headers=owner_b).status_code == 404
    assert client.patch(f"/api/buyers/{buyer_a['id']}", headers=owner_b, json={"name": "X"}).status_code == 404

    # Worker B cannot push a record or observation or confirm vaccination for Farm A's house
    cross_push = client.post(
        "/api/sync/push",
        headers=worker_b,
        json={
            "records": [
                {
                    "id": str(uuid.uuid4()),
                    "house_id": house_a["id"],
                    "record_date": TODAY,
                    "eggs_good": 100,
                    "eggs_cracked": 0,
                    "eggs_rejected": 0,
                    "eggs_dirty": 0,
                    "feed_kg": 10,
                    "water_liters": None,
                    "dead": 0,
                    "culled": 0,
                    "notes": "",
                    "base_version": 0,
                    "client_updated_at": datetime.now(UTC).isoformat(),
                }
            ]
        },
    ).json()["results"][0]
    assert cross_push["status"] == "rejected"

    cross_vacc = client.post(
        "/api/sync/vaccinations",
        headers=worker_b,
        json={
            "confirmations": [
                {"schedule_id": vacc_a["id"], "confirmed_at": datetime.now(UTC).isoformat(), "note": ""}
            ]
        },
    ).json()["results"][0]
    assert cross_vacc["status"] == "rejected"


def test_existing_seeded_data_belongs_to_default_farm(db: Session) -> None:
    farms = list(db.scalars(select(Farm)))
    assert len(farms) == 1
    houses = list(db.scalars(select(ChickenHouse)))
    assert len(houses) == 4
    assert all(h.farm_id == farms[0].id for h in houses)
