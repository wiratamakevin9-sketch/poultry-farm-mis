"""Phase 3 tests: UC13 Biosecurity activities (offline sync, idempotency, unified history, disinfection days, farm isolation)."""

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.config import settings
from app.farm_time import farm_today

TODAY = farm_today()


def test_offline_biosecurity_push_is_idempotent_and_tracks_disinfection(
    client: TestClient, owner_headers: dict, worker_headers: dict
) -> None:
    houses = client.get("/api/houses", headers=owner_headers).json()
    k1 = houses[0]["id"]
    three_days_ago = (datetime.now(UTC) - timedelta(days=3)).isoformat()
    act_id = str(uuid.uuid4())
    payload = {
        "activities": [
            {
                "id": act_id,
                "house_id": k1,
                "activity_type": "DISINFECTION",
                "performed_at": three_days_ago,
                "product_used": "BKC 20%",
                "notes": "Semprot seluruh dinding",
            },
            {
                "id": str(uuid.uuid4()),
                "house_id": None,
                "activity_type": "FOOTBATH_CHANGE",
                "performed_at": datetime.now(UTC).isoformat(),
                "product_used": "Kaporit",
                "notes": "Bak celup gerbang utama",
            },
        ]
    }
    first = client.post("/api/sync/biosecurity", headers=worker_headers, json=payload).json()
    second = client.post("/api/sync/biosecurity", headers=worker_headers, json=payload).json()
    assert [r["status"] for r in first["results"]] == ["accepted", "accepted"]
    assert [r["status"] for r in second["results"]] == ["accepted", "accepted"]

    hist = client.get("/api/biosecurity", headers=owner_headers).json()
    assert len(hist["activities"]) == 2
    by_house = {d["house_id"]: d for d in hist["disinfection_status"]}
    assert by_house[k1]["days_since_disinfection"] in (2, 3, 4)
    assert by_house[houses[1]["id"]]["days_since_disinfection"] is None


def test_confirmed_vaccination_appears_in_biosecurity_history(
    client: TestClient, owner_headers: dict, worker_headers: dict
) -> None:
    k1 = client.get("/api/houses", headers=owner_headers).json()[0]["id"]
    vacc = client.post(
        "/api/vaccinations",
        headers=owner_headers,
        json={
            "house_id": k1,
            "scheduled_date": TODAY.isoformat(),
            "vaccine_name": "ND-IB",
            "method": "DRINKING_WATER",
        },
    ).json()

    # Before confirmation, not in biosecurity history
    assert client.get("/api/biosecurity", headers=owner_headers).json()["activities"] == []

    # Worker confirms vaccination offline
    client.post(
        "/api/sync/vaccinations",
        headers=worker_headers,
        json={
            "confirmations": [
                {
                    "schedule_id": vacc["id"],
                    "confirmed_at": datetime.now(UTC).isoformat(),
                    "note": "Selesai pagi",
                }
            ]
        },
    )

    hist = client.get("/api/biosecurity?activity_type=VACCINATION", headers=owner_headers).json()
    assert len(hist["activities"]) == 1
    assert hist["activities"][0]["source"] == "VACCINATION_SCHEDULE"
    assert hist["activities"][0]["product_used"] == "ND-IB"


def test_biosecurity_farm_isolation(
    client: TestClient, owner_headers: dict, worker_headers: dict, monkeypatch
) -> None:
    monkeypatch.setattr(settings, "registration_enabled", True)
    reg = client.post(
        "/api/auth/register",
        json={
            "owner_name": "Pemilik B",
            "username": "owner_bio_b",
            "password": "password123",
            "farm_name": "Peternakan B",
        },
    ).json()
    headers_b = {"Authorization": f"Bearer {reg['access_token']}"}

    client.post(
        "/api/sync/biosecurity",
        headers=worker_headers,
        json={
            "activities": [
                {
                    "id": str(uuid.uuid4()),
                    "house_id": None,
                    "activity_type": "VISITOR_ENTRY",
                    "performed_at": datetime.now(UTC).isoformat(),
                    "product_used": "",
                    "notes": "Tamu Farm A",
                }
            ]
        },
    )
    assert len(client.get("/api/biosecurity", headers=owner_headers).json()["activities"]) == 1
    assert client.get("/api/biosecurity", headers=headers_b).json()["activities"] == []
