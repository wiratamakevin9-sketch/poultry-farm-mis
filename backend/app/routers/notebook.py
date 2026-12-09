"""UC5: Digitise handwritten notebook photo using Gemini (never auto-saves daily records)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select

from app import gemini_client
from app.config import settings
from app.deps import CurrentUser, DbSession
from app.models import ChickenHouse, NotebookDraft
from app.schemas import NotebookDraftOut

router = APIRouter(prefix="/api/notebook", tags=["notebook"])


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


def _reencode_jpeg(raw: bytes) -> bytes:
    try:
        image = Image.open(BytesIO(raw))
        image = ImageOps.exif_transpose(image).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "File bukan gambar yang valid."
        ) from None
    image.thumbnail((settings.max_photo_side, settings.max_photo_side))
    out = BytesIO()
    image.save(out, format="JPEG", quality=85, optimize=True)
    return out.getvalue()


@router.put("/photos/{draft_id}", response_model=NotebookDraftOut)
async def upload_and_extract_notebook(
    draft_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
    taken_at: datetime | None = Form(None),
) -> NotebookDraftOut:
    """Upload a notebook photo and extract draft daily records via Gemini.

    Does NOT write to daily_records; the worker must review and save each draft via UC4.
    """
    existing = db.get(NotebookDraft, draft_id)
    if existing is not None:
        if existing.farm_id != user.farm_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Draf buku catatan tidak ditemukan.")
        return NotebookDraftOut.model_validate(existing)

    if not gemini_client.is_gemini_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Fitur belum diaktifkan")

    raw = await file.read(settings.max_photo_bytes + 1)
    if len(raw) == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File foto kosong.")
    if len(raw) > settings.max_photo_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Ukuran foto terlalu besar.")

    jpeg_bytes = _reencode_jpeg(raw)

    houses = list(
        db.scalars(
            select(ChickenHouse)
            .where(ChickenHouse.farm_id == user.farm_id, ChickenHouse.is_active.is_(True))
            .order_by(ChickenHouse.name)
        )
    )

    try:
        extracted = gemini_client.extract_notebook_from_image(
            jpeg_bytes, "image/jpeg", [h.name for h in houses]
        )
    except gemini_client.GeminiDisabledError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    except gemini_client.GeminiTemporaryError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None

    rel_path = Path("notebook") / str(user.farm_id) / f"{draft_id}.jpg"
    full_path = Path(settings.photo_dir) / rel_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    full_path.write_bytes(jpeg_bytes)

    drafts_payload = []
    for item in extracted.records:
        dumped = item.model_dump()
        dumped["house_id"] = _match_house_id(item.house_name, houses)
        drafts_payload.append(dumped)

    draft = NotebookDraft(
        id=draft_id,
        farm_id=user.farm_id,
        file_path=rel_path.as_posix(),
        status="EXTRACTED",
        drafts_json=drafts_payload,
        error_message="",
        taken_at=taken_at or datetime.now(timezone.utc),
        created_by=user.id,
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return NotebookDraftOut.model_validate(draft)


@router.get("/drafts", response_model=list[NotebookDraftOut])
def list_notebook_drafts(user: CurrentUser, db: DbSession) -> list[NotebookDraftOut]:
    rows = db.scalars(
        select(NotebookDraft)
        .where(NotebookDraft.farm_id == user.farm_id)
        .order_by(NotebookDraft.created_at.desc())
        .limit(30)
    ).all()
    return [NotebookDraftOut.model_validate(r) for r in rows]


@router.post("/drafts/{draft_id}/confirm", response_model=NotebookDraftOut)
def confirm_notebook_draft(
    draft_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> NotebookDraftOut:
    """Mark a notebook draft as confirmed after the worker saves the normal UC4 daily record."""
    draft = db.get(NotebookDraft, draft_id)
    if draft is None or draft.farm_id != user.farm_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Draf buku catatan tidak ditemukan.")
    draft.status = "CONFIRMED"
    db.commit()
    db.refresh(draft)
    return NotebookDraftOut.model_validate(draft)
