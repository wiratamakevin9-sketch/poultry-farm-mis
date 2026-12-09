"""UC11: Farm Assistant (Gemini, owner-only, online-only, farm-scoped retrieval with citations)."""

from __future__ import annotations

from datetime import timedelta
import re
import time

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import gemini_client
from app.deps import DbSession, OwnerUser
from app.disease_ranker import DISCLAIMER_ID
from app.farm_time import farm_today
from app.models import (
    Alert,
    AssistantLog,
    BiosecurityActivity,
    ChickenHouse,
    DailyRecord,
    DailyWeather,
    Farm,
    Treatment,
)
from app.stock import feed_batch_stocks

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

HEALTH_QUESTION_RE = re.compile(
    r"\b(sakit|penyakit|diagnos\w*|obat\w*|dosis|antibiotik|vaksin\w*|gejala|ngorok|diare|mati|kematian|snot|tetelo|nd|ai|ib|crd|koksid\w*)\b",
    re.IGNORECASE,
)


class AskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)


def _gather_farm_context(db: Session, farm_id) -> tuple[str, list[dict]]:
    """Retrieve ONLY this farm's data and build prompt context + structured citations."""
    today = farm_today()
    since_14 = today - timedelta(days=14)
    since_7 = today - timedelta(days=7)

    farm = db.get(Farm, farm_id)
    houses = list(
        db.scalars(
            select(ChickenHouse)
            .where(ChickenHouse.farm_id == farm_id, ChickenHouse.is_active.is_(True))
            .order_by(ChickenHouse.name)
        )
    )
    house_names = {h.id: h.name for h in houses}

    records = list(
        db.scalars(
            select(DailyRecord)
            .where(
                DailyRecord.farm_id == farm_id,
                DailyRecord.deleted_at.is_(None),
                DailyRecord.record_date >= since_14,
            )
            .order_by(DailyRecord.record_date.desc())
            .limit(40)
        )
    )
    alerts = list(
        db.scalars(
            select(Alert)
            .where(Alert.farm_id == farm_id)
            .order_by(Alert.record_date.desc())
            .limit(15)
        )
    )
    treatments = list(
        db.scalars(
            select(Treatment)
            .where(Treatment.farm_id == farm_id)
            .order_by(Treatment.end_date.desc())
            .limit(10)
        )
    )
    bio = list(
        db.scalars(
            select(BiosecurityActivity)
            .where(BiosecurityActivity.farm_id == farm_id)
            .order_by(BiosecurityActivity.performed_at.desc())
            .limit(10)
        )
    )
    weather = list(
        db.scalars(
            select(DailyWeather)
            .where(DailyWeather.farm_id == farm_id, DailyWeather.weather_date >= since_7)
            .order_by(DailyWeather.weather_date.desc())
        )
    )
    batches = feed_batch_stocks(db, farm_id)

    citations: list[dict] = []
    lines = [
        f"Peternakan: {farm.name if farm else '-'} (Tanggal hari ini: {today.isoformat()})",
        "Kandang aktif: " + (", ".join(h.name for h in houses) or "belum ada"),
        "",
        "CATATAN HARIAN TERBARU (maks 14 hari):",
    ]
    for r in records[:20]:
        hname = house_names.get(r.house_id, "Kandang")
        total_eggs = r.eggs_good + r.eggs_cracked + r.eggs_dirty + r.eggs_rejected
        lines.append(
            f"- [REC:{r.id}] {r.record_date.isoformat()} {hname}: telur={total_eggs} (bagus={r.eggs_good}), "
            f"pakan={r.feed_kg} kg, mati={r.dead}, afkir={r.culled}"
        )
        citations.append(
            {
                "kind": "RECORD",
                "id": str(r.id),
                "label": f"{hname} ({r.record_date.isoformat()})",
                "link": f"/pemilik/catatan?house_id={r.house_id}",
            }
        )

    lines.append("\nPERINGATAN PRODUKSI & KEMUNGKINAN PENYEBAB:")
    for a in alerts[:10]:
        hname = house_names.get(a.house_id, "Kandang")
        causes = ", ".join(c.get("name_id", "") for c in (a.ranked_causes_json or [])[:3])
        lines.append(
            f"- [ALERT:{a.id}] {a.record_date.isoformat()} {hname} ({a.severity}/{a.status}): "
            f"{a.summary}. Kemungkinan untuk dibahas dokter hewan: {causes or '-'}."
        )
        citations.append(
            {
                "kind": "ALERT",
                "id": str(a.id),
                "label": f"Peringatan {hname} ({a.record_date.isoformat()})",
                "link": f"/pemilik/kesehatan/peringatan/{a.id}",
            }
        )

    lines.append("\nPENGOBATAN & MASA HENTI OBAT:")
    for t in treatments[:5]:
        hname = house_names.get(t.house_id, "Kandang")
        sellable_from = t.end_date + timedelta(days=t.withdrawal_days + 1)
        lines.append(
            f"- {hname}: {t.medicine_name} ({t.start_date} s/d {t.end_date}), "
            f"telur bisa dijual lagi mulai {sellable_from}"
        )

    lines.append("\nSTOK BATCH PAKAN:")
    for b in batches[:10]:
        batch = b["batch"]
        lines.append(
            f"- {batch.feed_type} ({batch.batch_code or batch.received_date}): sisa {b['remaining_kg']} kg"
        )

    lines.append("\nBIOSEKURITI TERBARU:")
    for act in bio[:5]:
        hname = house_names.get(act.house_id, "Seluruh peternakan") if act.house_id else "Seluruh peternakan"
        lines.append(f"- {act.performed_at.date().isoformat()} {hname}: {act.activity_type.value} ({act.product_used})")

    lines.append("\nCUACA 7 HARI TERAKHIR:")
    for w in weather:
        lines.append(
            f"- {w.weather_date.isoformat()}: suhu {w.temp_min_c}-{w.temp_max_c} C, "
            f"lembap {w.humidity_pct}%, hujan {w.rain_mm} mm"
        )

    return "\n".join(lines), citations[:12]


@router.post("/ask")
def ask_assistant(body: AskRequest, owner: OwnerUser, db: DbSession) -> dict:
    """Owner-only online assistant grounded strictly in this farm's records."""
    if not gemini_client.is_gemini_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Fitur belum diaktifkan")

    context_text, citations = _gather_farm_context(db, owner.farm_id)
    question = body.question.strip()
    is_health_q = bool(HEALTH_QUESTION_RE.search(question))

    prompt = (
        "Anda adalah asisten manajemen data peternakan ayam petelur untuk pemilik peternakan.\n"
        "Jawab dalam Bahasa Indonesia yang sangat sederhana, singkat, dan jelas.\n"
        "ATURAN WAJIB:\n"
        "1. Jawab HANYA berdasarkan data peternakan di bawah ini. Jika data tidak ada, katakan tidak ada data.\n"
        "2. Sebutkan ID rujukan seperti [REC:...] atau [ALERT:...] yang dipakai.\n"
        "3. JANGAN PERNAH mendiagnosis penyakit atau memberikan dosis/resep obat, bahkan jika pemilik memintanya secara langsung.\n"
        "4. Untuk setiap pertanyaan tentang kesehatan ayam, gejala, penyakit, atau obat, SELALU akhiri dengan: "
        f'"{DISCLAIMER_ID}"\n\n'
        f"DATA PETERNAKAN:\n{context_text}\n\n"
        f"PERTANYAAN PEMILIK:\n{question}\n"
    )

    started = time.perf_counter()
    try:
        answer, model_name = gemini_client.generate_text_answer(prompt)
    except gemini_client.GeminiDisabledError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    except gemini_client.GeminiTemporaryError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from None
    latency_ms = int((time.perf_counter() - started) * 1000)

    if is_health_q and DISCLAIMER_ID.lower() not in answer.lower():
        answer = f"{answer}\n\n{DISCLAIMER_ID}".strip()

    # Keep only citations mentioned in the answer if any were cited; otherwise include top relevant ones.
    cited = [c for c in citations if c["id"] in answer]
    if not cited:
        cited = citations[:5]

    log = AssistantLog(
        farm_id=owner.farm_id,
        user_id=owner.id,
        question=question,
        citations_json=cited,
        answer=answer,
        latency_ms=latency_ms,
        model=model_name,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "id": str(log.id),
        "question": log.question,
        "answer": log.answer,
        "citations": cited,
        "model": log.model,
        "latency_ms": log.latency_ms,
        "disclaimer": DISCLAIMER_ID,
        "created_at": log.created_at.isoformat(),
    }


@router.get("/history")
def assistant_history(owner: OwnerUser, db: DbSession) -> list[dict]:
    rows = db.scalars(
        select(AssistantLog)
        .where(AssistantLog.farm_id == owner.farm_id)
        .order_by(AssistantLog.created_at.desc())
        .limit(20)
    ).all()
    return [
        {
            "id": str(r.id),
            "question": r.question,
            "answer": r.answer,
            "citations": r.citations_json,
            "model": r.model,
            "latency_ms": r.latency_ms,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
