"""Backend-only Google Gemini API client wrapper (UC5, UC6, UC11).

Uses the official `google-genai` SDK with structured JSON response schemas.
Never called from the frontend. Keys are read only from environment variables.
If GEMINI_API_KEY is empty, raises GeminiDisabledError (HTTP 503 "Fitur belum diaktifkan").
"""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel, Field

from app.config import settings
from app.symptoms import SYMPTOMS

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
FALLBACK_GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.8-flash")
_CACHED_CLIENT: tuple[str, int, Any] | None = None


class GeminiDisabledError(RuntimeError):
    """Raised when GEMINI_API_KEY is not configured."""


class GeminiTemporaryError(RuntimeError):
    """Raised on timeout, rate-limit, quota, or transient Gemini API failures."""


class NotebookFieldConfidence(BaseModel):
    date: float | None = Field(default=None, ge=0.0, le=1.0)
    house_name: float | None = Field(default=None, ge=0.0, le=1.0)
    eggs_good: float | None = Field(default=None, ge=0.0, le=1.0)
    eggs_cracked: float | None = Field(default=None, ge=0.0, le=1.0)
    eggs_dirty: float | None = Field(default=None, ge=0.0, le=1.0)
    eggs_rejected: float | None = Field(default=None, ge=0.0, le=1.0)
    feed_kg: float | None = Field(default=None, ge=0.0, le=1.0)
    dead: float | None = Field(default=None, ge=0.0, le=1.0)
    culled: float | None = Field(default=None, ge=0.0, le=1.0)
    notes: float | None = Field(default=None, ge=0.0, le=1.0)


class NotebookDraftItem(BaseModel):
    date: str | None = None
    house_name: str | None = None
    eggs_good: int | None = None
    eggs_cracked: int | None = None
    eggs_dirty: int | None = None
    eggs_rejected: int | None = None
    feed_kg: float | None = None
    dead: int | None = None
    culled: int | None = None
    notes: str | None = None
    confidence: NotebookFieldConfidence = Field(default_factory=NotebookFieldConfidence)


class NotebookExtractionResult(BaseModel):
    records: list[NotebookDraftItem] = Field(default_factory=list)


class VoiceExtractionResult(BaseModel):
    transcript: str = ""
    house_name: str | None = None
    eggs_good: int | None = None
    eggs_cracked: int | None = None
    eggs_dirty: int | None = None
    eggs_rejected: int | None = None
    feed_kg: float | None = None
    dead: int | None = None
    culled: int | None = None
    symptoms: list[str] = Field(default_factory=list)
    notes: str | None = None
    confidence: dict[str, float] = Field(default_factory=dict)


def is_gemini_enabled() -> bool:
    return bool(settings.gemini_api_key.strip())


def active_model() -> str:
    return settings.gemini_model.strip() or DEFAULT_GEMINI_MODEL


def _make_client():
    global _CACHED_CLIENT
    if not is_gemini_enabled():
        raise GeminiDisabledError("Fitur belum diaktifkan")
    api_key = settings.gemini_api_key.strip()
    timeout_ms = settings.gemini_timeout_seconds * 1000
    if _CACHED_CLIENT is not None and _CACHED_CLIENT[0] == api_key and _CACHED_CLIENT[1] == timeout_ms:
        return _CACHED_CLIENT[2]

    from google import genai
    from google.genai import types

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )
    _CACHED_CLIENT = (api_key, timeout_ms, client)
    return client


def _candidate_models() -> list[str]:
    primary = active_model()
    models = [primary]
    for fb in FALLBACK_GEMINI_MODELS:
        if fb not in models:
            models.append(fb)
    return models


def _call_structured_multimodal(
    prompt: str,
    media_bytes: bytes,
    mime_type: str,
    schema_model: type[BaseModel],
) -> dict[str, Any]:
    """Send multimodal content to Gemini and parse JSON matching schema_model."""
    client = _make_client()
    from google.genai import types

    try:
        response = client.models.generate_content(
            model=active_model(),
            contents=[
                prompt,
                types.Part.from_bytes(data=media_bytes, mime_type=mime_type),
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_json_schema=schema_model.model_json_schema(),
            ),
        )
        raw_text = response.text or "{}"
        return json.loads(raw_text)
    except GeminiDisabledError:
        raise
    except Exception as exc:
        logger.warning("Gemini API call failed: %s", type(exc).__name__)
        raise GeminiTemporaryError(
            "Layanan AI sedang sibuk atau tidak terjangkau. Data tetap aman di antrean."
        ) from exc


def extract_notebook_from_image(
    image_bytes: bytes,
    mime_type: str,
    house_names: list[str],
) -> NotebookExtractionResult:
    """UC5: Read handwritten poultry farm notebook photo into draft records."""
    houses_text = ", ".join(house_names) if house_names else "(tidak ada daftar kandang)"
    prompt = (
        "Anda membantu membaca foto buku catatan harian peternakan ayam petelur di Indonesia.\n"
        f"Daftar kandang yang ada di peternakan ini: {houses_text}.\n"
        "Ekstrak setiap baris/catatan harian yang terlihat pada halaman buku catatan.\n"
        "Aturan penting:\n"
        "- Format tanggal YYYY-MM-DD jika tertulis, jika tidak terbaca isi null.\n"
        "- Jangan mengarang angka. Jika suatu angka atau tulisan tidak terbaca atau tidak ada, isi null.\n"
        "- Isi confidence (0.0 sampai 1.0) untuk setiap kolom yang dibaca.\n"
        "- Catatan tambahan (notes) tulis dalam Bahasa Indonesia sesuai tulisan di buku.\n"
    )
    data = _call_structured_multimodal(prompt, image_bytes, mime_type, NotebookExtractionResult)
    return NotebookExtractionResult.model_validate(data)


def extract_voice_note(
    audio_bytes: bytes,
    mime_type: str,
    house_names: list[str],
) -> VoiceExtractionResult:
    """UC6: Transcribe Indonesian voice note and extract daily numbers & symptom codes."""
    houses_text = ", ".join(house_names) if house_names else "(tidak ada daftar kandang)"
    symptom_list = "\n".join(f"- {code}: {label}" for code, label in SYMPTOMS.items())
    prompt = (
        "Anda membantu menyalin catatan suara pekerja peternakan ayam petelur dalam Bahasa Indonesia.\n"
        f"Daftar kandang di peternakan ini: {houses_text}.\n"
        f"Kode gejala yang valid:\n{symptom_list}\n"
        "Aturan penting:\n"
        "- Tulis transkrip lengkap ucapan pekerja dalam Bahasa Indonesia pada field transcript.\n"
        "- Ekstrak angka telur (eggs_good, eggs_cracked, eggs_dirty, eggs_rejected), "
        "pakan dalam kg (feed_kg), ayam mati (dead), ayam afkir (culled) hanya jika disebutkan; "
        "jika tidak disebutkan, isi null.\n"
        "- Untuk symptoms, hanya gunakan kode gejala yang valid di atas yang benar-benar disebutkan.\n"
        "- Jangan pernah memberikan diagnosis penyakit atau dosis obat.\n"
    )
    data = _call_structured_multimodal(prompt, audio_bytes, mime_type, VoiceExtractionResult)
    parsed = VoiceExtractionResult.model_validate(data)
    # Enforce whitelist of known symptom codes.
    parsed.symptoms = [code for code in parsed.symptoms if code in SYMPTOMS]
    return parsed


def generate_text_answer(prompt: str) -> tuple[str, str]:
    """UC11 helper: text-only Gemini call with fast fallback on temporary 503/429 spikes."""
    client = _make_client()
    last_exc: Exception | None = None
    for model_name in _candidate_models():
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            return (response.text or "").strip(), model_name
        except GeminiDisabledError:
            raise
        except Exception as exc:
            last_exc = exc
            code = getattr(exc, "code", None)
            logger.warning("Gemini text call failed (%s, model=%s, code=%s)", type(exc).__name__, model_name, code)
            # Only fail over to fallback model on temporary server/rate-limit/model-unavailable errors.
            if code not in (429, 500, 503, 504, 404, None):
                break
    raise GeminiTemporaryError(
        "Asisten AI sedang sibuk atau tidak terjangkau. Coba lagi beberapa saat."
    ) from last_exc
