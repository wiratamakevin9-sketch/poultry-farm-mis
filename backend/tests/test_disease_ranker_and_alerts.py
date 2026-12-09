"""Tests for Phase 6: UC9 probable-cause ranking and UC10 health alerts & follow-up."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
from pathlib import Path
import re
import uuid
import zlib

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.disease_ranker import (
    CONDITIONS_PATH,
    DISCLAIMER_ID,
    DRAFT_BANNER_ID,
    URGENT_BANNER_ID,
    rank_probable_causes,
)
from app.farm_time import farm_today
from app.models import AnomalyModel, ChickenHouse, DailyRecord, Farm, Flock, Role, User
from app.security import hash_password

RANKER_VECTORS = Path(__file__).resolve().parents[1] / "ml" / "ranker_vectors.json"


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    """Decompress FlateDecode PDF streams so we can assert safety text is rendered in the PDF."""
    chunks = [pdf_bytes.decode("latin-1", errors="ignore")]
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", pdf_bytes, re.DOTALL):
        try:
            chunks.append(zlib.decompress(match.group(1)).decode("latin-1", errors="ignore"))
        except zlib.error:
            pass
    return "\n".join(chunks)


def test_conditions_kb_contains_zero_dosage_or_treatment_wording():
    """MANDATORY SAFETY TEST: knowledge base must never contain dosage wording."""
    raw = CONDITIONS_PATH.read_text(encoding="utf-8")
    data = json.loads(raw)
    assert data["status"] == "DRAFT_NOT_VET_REVIEWED"
    assert data["reviewed_by"] == ""

    forbidden_patterns = [
        r"\bdosis\b",
        r"\bmg\b",
        r"\bml\b",
        r"per\s+liter",
        r"gram\s+per",
    ]
    for pat in forbidden_patterns:
        assert re.search(pat, raw, flags=re.IGNORECASE) is None, f"Forbidden dosage wording matched: {pat}"


def test_shared_ranker_vectors_match_expected():
    spec = json.loads(RANKER_VECTORS.read_text(encoding="utf-8"))
    for case in spec["cases"]:
        res = rank_probable_causes(**case["input"])
        assert res["disclaimer"] == DISCLAIMER_ID
        assert res["draft_notice"] == DRAFT_BANNER_ID
        assert res["urgent_mortality"] is case["expected_urgent"], case["name"]
        if case["expected_urgent"]:
            assert res["urgent_notice"] == URGENT_BANNER_ID
        assert len(res["causes"]) >= 1
        assert res["causes"][0]["code"] == case["expected_top1"], case["name"]


def test_alert_workflow_pdf_followups_outcome_retrain_and_isolation(
    client: TestClient, db: Session
):
    worker_h = _login(client, "pekerja1", "pekerja123")
    owner_h = _login(client, "pemilik", "pemilik123")

    house = db.scalar(select(ChickenHouse).where(ChickenHouse.name == "Kandang 1"))
    assert house is not None
    flock = db.scalar(select(Flock).where(Flock.house_id == house.id, Flock.is_active.is_(True)))
    assert flock is not None
    worker = db.scalar(select(User).where(User.username == "pekerja1"))
    assert worker is not None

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

    # Push severe HDP drop + mortality spike -> urgent alert + ranked causes
    rec_id = str(uuid.uuid4())
    r = client.post(
        "/api/sync/push",
        headers=worker_h,
        json={
            "records": [
                {
                    "id": rec_id,
                    "house_id": str(house.id),
                    "record_date": today_date.isoformat(),
                    "eggs_good": 1800,
                    "eggs_cracked": 10,
                    "eggs_dirty": 5,
                    "eggs_rejected": 5,
                    "feed_kg": 420.0,
                    "dead": 18,
                    "culled": 0,
                    "notes": "Banyak ayam mati mendadak",
                    "base_version": 0,
                    "client_updated_at": datetime.now(timezone.utc).isoformat(),
                }
            ]
        },
    )
    assert r.status_code == 200
    assert r.json()["results"][0]["status"] == "accepted"

    alerts = client.get("/api/alerts", headers=owner_h).json()
    assert len(alerts) == 1
    alert_id = alerts[0]["id"]
    assert alerts[0]["disclaimer"] == DISCLAIMER_ID
    assert alerts[0]["draft_notice"] == DRAFT_BANNER_ID
    assert alerts[0]["urgent_notice"] == URGENT_BANNER_ID
    assert len(alerts[0]["ranked_causes"]) >= 3

    # Opening alert transitions NEW -> SEEN
    detail = client.get(f"/api/alerts/{alert_id}", headers=owner_h).json()
    assert detail["status"] == "SEEN"

    # Forward + save vet advice
    upd = client.patch(
        f"/api/alerts/{alert_id}",
        headers=owner_h,
        json={"forwarded_via": "WHATSAPP", "vet_advice": "Pisahkan ayam lesu, tunggu kunjungan dokter."},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "FORWARDED"

    # Add follow-up action
    fu = client.post(
        f"/api/alerts/{alert_id}/followups",
        headers=owner_h,
        json={"action": "Isolasi ayam dan bersihkan tempat minum", "actor_name": "Pekerja Satu"},
    )
    assert fu.status_code == 201
    assert len(fu.json()["followups"]) == 1

    # PDF includes disclaimer, draft notice, and urgent mortality notice
    pdf_res = client.get(f"/api/alerts/{alert_id}/pdf", headers=owner_h)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    pdf_text = _extract_pdf_text(pdf_res.content)
    assert DISCLAIMER_ID in pdf_text
    assert DRAFT_BANNER_ID in pdf_text
    assert URGENT_BANNER_ID in pdf_text

    # Record vet-confirmed outcome -> closes alert and triggers UC7 model retraining!
    models_before = db.scalar(select(func.count(AnomalyModel.id)))
    out_res = client.post(
        f"/api/alerts/{alert_id}/outcome",
        headers=owner_h,
        json={"outcome_code": "FALSE_ALARM", "outcome_note": "Salah catat saat listrik padam"},
    )
    assert out_res.status_code == 200
    out_body = out_res.json()
    assert out_body["status"] == "CLOSED"
    assert out_body["outcome_code"] == "FALSE_ALARM"
    assert out_body["retrained_model_version"].startswith("farm-rz-")
    assert db.scalar(select(func.count(AnomalyModel.id))) == (models_before or 0) + 1

    # Farm isolation: another farm gets 404 on detail, PDF, followups, outcome
    farm2 = Farm(name="Peternakan Isolasi")
    db.add(farm2)
    db.flush()
    db.add(
        User(
            farm_id=farm2.id,
            username="pemilik_iso",
            full_name="Pemilik Iso",
            password_hash=hash_password("secret123"),
            role=Role.OWNER,
        )
    )
    db.commit()
    h2 = _login(client, "pemilik_iso", "secret123")
    assert client.get(f"/api/alerts/{alert_id}", headers=h2).status_code == 404
    assert client.get(f"/api/alerts/{alert_id}/pdf", headers=h2).status_code == 404
    assert (
        client.post(
            f"/api/alerts/{alert_id}/outcome",
            headers=h2,
            json={"outcome_code": "OTHER"},
        ).status_code
        == 404
    )
