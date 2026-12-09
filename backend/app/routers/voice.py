"""UC6: Voice notes recorded offline and transcribed/extracted via Gemini when online."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select

from app import gemini_client
from app.config import settings
from app.deps import CurrentUser, DbSession
from app.models import ChickenHouse, VoiceNote
from app.schemas import VoiceApplyIn, VoiceNoteOut
from app.symptoms import SYMPTOMS

router = APIRouter(prefix="/api/voice-notes", tags=["voice-notes"])

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB (~2 min audio)
MAX_DURATION_SECONDS = 125


def _match_house_id(house_name: str | None, houses: list[ChickenHouse]) -> str | None:
    if not house_name:
        return None
    needle = house_name.strip().lower()
    if not needle:
        return None
    for h in houses:
        if h.name.strip().lower() == needle:
            return str(h.id)
    for h in houses:
        if needle in h.name.strip().lower() or h.name.strip().lower() in needle:
            return str(h.id)
    return None


@router.put("/{note_id}", response_model=VoiceNoteOut)
async def upload_and_extract_voice_note(
    note_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
    house_id: uuid.UUID | None = Form(None),
    duration_seconds: int | None = Form(None),
    recorded_at: datetime | None = Form(None),
) -> VoiceNoteOut:
    """Upload a voice note and extract Indonesian transcript + proposed values via Gemini.

    Does NOT write to daily_records or health_observations without worker confirmation.
    """
    existing = db.get(VoiceNote, note_id)
    if existing is not None:
        if existing.farm_id != user.farm_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Catatan suara tidak ditemukan.")
        return VoiceNoteOut.model_validate(existing)

    if not gemini_client.is_gemini_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Fitur belum diaktifkan")

    if duration_seconds is not None and duration_seconds > MAX_DURATION_SECONDS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Durasi rekaman maksimal 2 menit."
        )

    if house_id is not None:
        house = db.get(ChickenHouse, house_id)
        if house is None or house.farm_id != user.farm_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Kandang tidak ditemukan.")

    raw = await file.read(MAX_AUDIO_BYTES + 1)
    if len(raw) == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File rekaman suara kosong.")
    if len(raw) > MAX_AUDIO_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Ukuran rekaman terlalu besar.")

    mime_type = (file.content_type or "audio/webm").split(";")[0].strip()
    if not mime_type.startswith("audio/") and mime_type != "video/webm":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Format file harus berupa audio.")

    houses = list(
        db.scalars(
            select(ChickenHouse)
            .where(ChickenHouse.farm_id == user.farm_id, ChickenHouse.is_active.is_(True))
            .order_by(ChickenHouse.name)
        )
    )

    try:
        extracted = gemini_client.extract_voice_note(raw, mime_type, [h.name for h in houses])
    except gemini_client.GeminiDisabledError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    except gemini_client.GeminiTemporaryError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None

    ext = "webm" if "webm" in mime_type else ("mp4" if "mp4" in mime_type else "ogg")
    rel_path = Path("voice") / str(user.farm_id) / f"{note_id}.{ext}"
    full_path = Path(settings.photo_dir) / rel_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    full_path.write_bytes(raw)

    dumped = extracted.model_dump()
    dumped["symptoms"] = [s for s in dumped.get("symptoms", []) if s in SYMPTOMS]
    matched_house = str(house_id) if house_id else _match_house_id(extracted.house_name, houses)
    dumped["house_id"] = matched_house

    note = VoiceNote(
        id=note_id,
        farm_id=user.farm_id,
        house_id=uuid.UUID(matched_house) if matched_house else house_id,
        file_path=rel_path.as_posix(),
        mime_type=mime_type,
        duration_seconds=duration_seconds,
        status="EXTRACTED",
        transcript=extracted.transcript,
        extracted_json=dumped,
        applied_target=None,
        error_message="",
        recorded_at=recorded_at or datetime.now(timezone.utc),
        created_by=user.id,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return VoiceNoteOut.model_validate(note)


@router.get("", response_model=list[VoiceNoteOut])
def list_voice_notes(user: CurrentUser, db: DbSession) -> list[VoiceNoteOut]:
    rows = db.scalars(
        select(VoiceNote)
        .where(VoiceNote.farm_id == user.farm_id)
        .order_by(VoiceNote.created_at.desc())
        .limit(30)
    ).all()
    return [VoiceNoteOut.model_validate(r) for r in rows]


@router.post("/{note_id}/apply", response_model=VoiceNoteOut)
def mark_voice_note_applied(
    note_id: uuid.UUID, body: VoiceApplyIn, user: CurrentUser, db: DbSession
) -> VoiceNoteOut:
    """Mark voice note as applied after worker confirms and saves via UC4 or health report."""
    note = db.get(VoiceNote, note_id)
    if note is None or note.farm_id != user.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Catatan suara tidak ditemukan.")
    note.status = "APPLIED"
    note.applied_target = body.target
    db.commit()
    db.refresh(note)
    return VoiceNoteOut.model_validate(note)
