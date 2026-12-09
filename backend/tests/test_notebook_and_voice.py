"""Tests for Phase 4: UC5 Notebook Photo and UC6 Voice Notes (mocked Gemini only)."""

from __future__ import annotations

import uuid
from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import gemini_client
from app.config import settings
from app.models import DailyRecord, Farm, HealthObservation, Role, User
from app.security import hash_password


def _make_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(240, 240, 240))
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_gemini_disabled_returns_503_when_api_key_empty(client: TestClient, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    headers = _login(client, "pekerja1", "pekerja123")

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["gemini_enabled"] is False

    r1 = client.put(
        f"/api/notebook/photos/{uuid.uuid4()}",
        headers=headers,
        files={"file": ("page.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert r1.status_code == 503
    assert "Fitur belum diaktifkan" in r1.json()["detail"]

    r2 = client.put(
        f"/api/voice-notes/{uuid.uuid4()}",
        headers=headers,
        files={"file": ("note.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert r2.status_code == 503
    assert "Fitur belum diaktifkan" in r2.json()["detail"]


def test_notebook_extract_good_and_partial_never_saves_daily_record(
    client: TestClient, db: Session, monkeypatch
):
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")
    headers = _login(client, "pekerja1", "pekerja123")

    before_count = db.scalar(select(func.count(DailyRecord.id)))

    def fake_extract(image_bytes: bytes, mime_type: str, house_names: list[str]):
        assert "Kandang 1" in house_names
        return gemini_client.NotebookExtractionResult(
            records=[
                gemini_client.NotebookDraftItem(
                    date="2026-12-10",
                    house_name="Kandang 1",
                    eggs_good=3800,
                    eggs_cracked=15,
                    eggs_dirty=None,  # unreadable stays null
                    eggs_rejected=5,
                    feed_kg=540.5,
                    dead=2,
                    culled=0,
                    notes="Catatan buku pagi",
                    confidence=gemini_client.NotebookFieldConfidence(
                        date=0.95,
                        house_name=0.92,
                        eggs_good=0.88,
                        eggs_dirty=0.2,
                        feed_kg=0.9,
                    ),
                )
            ]
        )

    monkeypatch.setattr(gemini_client, "extract_notebook_from_image", fake_extract)

    draft_id = str(uuid.uuid4())
    res = client.put(
        f"/api/notebook/photos/{draft_id}",
        headers=headers,
        files={"file": ("page.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == draft_id
    assert body["status"] == "EXTRACTED"
    assert len(body["drafts_json"]) == 1
    row = body["drafts_json"][0]
    assert row["eggs_good"] == 3800
    assert row["eggs_dirty"] is None
    assert row["house_id"] is not None  # matched Kandang 1

    # Confirm nothing was saved to daily_records automatically.
    after_count = db.scalar(select(func.count(DailyRecord.id)))
    assert after_count == before_count

    # Idempotent retry returns the same draft without error.
    res_again = client.put(
        f"/api/notebook/photos/{draft_id}",
        headers=headers,
        files={"file": ("page.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert res_again.status_code == 200
    assert res_again.json()["id"] == draft_id

    # Worker marks draft confirmed after saving normal UC4 record.
    conf = client.post(f"/api/notebook/drafts/{draft_id}/confirm", headers=headers)
    assert conf.status_code == 200
    assert conf.json()["status"] == "CONFIRMED"


def test_notebook_timeout_returns_503_so_client_keeps_queue(client: TestClient, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")
    headers = _login(client, "pekerja1", "pekerja123")

    def fake_timeout(*args, **kwargs):
        raise gemini_client.GeminiTemporaryError("timeout")

    monkeypatch.setattr(gemini_client, "extract_notebook_from_image", fake_timeout)
    res = client.put(
        f"/api/notebook/photos/{uuid.uuid4()}",
        headers=headers,
        files={"file": ("page.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert res.status_code == 503


def test_voice_note_extract_symptoms_and_numbers_without_auto_save(
    client: TestClient, db: Session, monkeypatch
):
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")
    headers = _login(client, "pekerja1", "pekerja123")

    before_records = db.scalar(select(func.count(DailyRecord.id)))
    before_obs = db.scalar(select(func.count(HealthObservation.id)))

    def fake_voice(audio_bytes: bytes, mime_type: str, house_names: list[str]):
        return gemini_client.VoiceExtractionResult(
            transcript="Kandang 2 telur bagus 3500 pakan 500 kilo ada ayam lesu dan ngorok",
            house_name="Kandang 2",
            eggs_good=3500,
            feed_kg=500.0,
            dead=3,
            symptoms=["LETHARGIC", "RESPIRATORY", "INVALID_CODE_SHOULD_DROP"],
            notes="Dari suara pagi",
            confidence={"eggs_good": 0.91, "feed_kg": 0.89},
        )

    monkeypatch.setattr(gemini_client, "extract_voice_note", fake_voice)

    note_id = str(uuid.uuid4())
    res = client.put(
        f"/api/voice-notes/{note_id}",
        headers=headers,
        data={"duration_seconds": "28"},
        files={"file": ("note.webm", b"OggS-fake-audio", "audio/webm")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["transcript"].startswith("Kandang 2")
    assert body["extracted_json"]["eggs_good"] == 3500
    assert body["extracted_json"]["symptoms"] == ["LETHARGIC", "RESPIRATORY"]
    assert body["house_id"] is not None

    # Nothing saved to daily_records or health_observations automatically.
    assert db.scalar(select(func.count(DailyRecord.id))) == before_records
    assert db.scalar(select(func.count(HealthObservation.id))) == before_obs

    # Apply confirmation
    applied = client.post(
        f"/api/voice-notes/{note_id}/apply",
        headers=headers,
        json={"target": "DAILY_RECORD"},
    )
    assert applied.status_code == 200
    assert applied.json()["status"] == "APPLIED"
    assert applied.json()["applied_target"] == "DAILY_RECORD"


def test_notebook_and_voice_farm_isolation(client: TestClient, db: Session, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "fake-test-key")
    farm2 = Farm(name="Peternakan Lain")
    db.add(farm2)
    db.flush()
    user2 = User(
        farm_id=farm2.id,
        username="pekerja_lain",
        full_name="Pekerja Lain",
        password_hash=hash_password("secret123"),
        role=Role.WORKER,
    )
    db.add(user2)
    db.commit()

    monkeypatch.setattr(
        gemini_client,
        "extract_notebook_from_image",
        lambda *a, **kw: gemini_client.NotebookExtractionResult(records=[]),
    )
    monkeypatch.setattr(
        gemini_client,
        "extract_voice_note",
        lambda *a, **kw: gemini_client.VoiceExtractionResult(transcript="halo"),
    )

    h1 = _login(client, "pekerja1", "pekerja123")
    h2 = _login(client, "pekerja_lain", "secret123")

    draft_id = str(uuid.uuid4())
    note_id = str(uuid.uuid4())
    assert (
        client.put(
            f"/api/notebook/photos/{draft_id}",
            headers=h1,
            files={"file": ("p.jpg", _make_jpeg_bytes(), "image/jpeg")},
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/voice-notes/{note_id}",
            headers=h1,
            files={"file": ("n.webm", b"audio", "audio/webm")},
        ).status_code
        == 200
    )

    # Farm 2 cannot see or confirm Farm 1's drafts or voice notes.
    assert client.get("/api/notebook/drafts", headers=h2).json() == []
    assert client.get("/api/voice-notes", headers=h2).json() == []
    assert client.post(f"/api/notebook/drafts/{draft_id}/confirm", headers=h2).status_code == 404
    assert (
        client.post(
            f"/api/voice-notes/{note_id}/apply",
            headers=h2,
            json={"target": "DAILY_RECORD"},
        ).status_code
        == 404
    )
