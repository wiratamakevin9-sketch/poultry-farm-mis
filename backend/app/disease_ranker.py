"""UC9 Probable-cause ranking engine (offline-capable, no Gemini, never a diagnosis).

IMPORTANT: Must match `frontend/src/lib/diseaseRanker.ts` identically.
Both are verified against `backend/ml/ranker_vectors.json`.
"""

from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
from typing import Any

from app.symptoms import SYMPTOMS

CONDITIONS_PATH = Path(__file__).resolve().parents[1] / "ml" / "conditions.json"

PRODUCTION_LABELS: dict[str, str] = {
    "HDP_DROP": "Produksi telur (HDP) turun",
    "FEED_DROP": "Konsumsi pakan per ekor turun",
    "MORTALITY_SPIKE": "Kematian ayam melonjak",
}

DISCLAIMER_ID = "Ini bukan diagnosis. Hubungi dokter hewan."
DRAFT_BANNER_ID = "Draf: belum ditinjau dokter hewan"
URGENT_BANNER_ID = "Hubungi dokter hewan sekarang"
HEADING_ID = "Kemungkinan penyebab untuk dibahas dengan dokter hewan"


@lru_cache(maxsize=1)
def load_knowledge_base() -> dict[str, Any]:
    return json.loads(CONDITIONS_PATH.read_text(encoding="utf-8"))


def is_draft_kb(kb: dict[str, Any] | None = None) -> bool:
    data = kb if kb is not None else load_knowledge_base()
    return not str(data.get("reviewed_by") or "").strip()


def rank_probable_causes(
    *,
    changes: list[str] | None = None,
    symptoms: list[str] | None = None,
    dead: int = 0,
    temp_max_c: float | None = None,
    days_since_disinfection: int | None = None,
    days_since_vaccination: int | None = None,
    kb: dict[str, Any] | None = None,
    top_n: int = 5,
) -> dict[str, Any]:
    """Rank top 3-5 possible causes to discuss with the veterinarian (NEVER a diagnosis)."""
    data = kb if kb is not None else load_knowledge_base()
    change_set = set(changes or [])
    symptom_set = set(symptoms or [])
    urgent = (
        "MORTALITY_SPIKE" in change_set
        or "SUDDEN_DEATH" in symptom_set
        or int(dead or 0) >= 10
    )

    scored: list[dict[str, Any]] = []
    for cond in data.get("conditions", []):
        weights = cond.get("weights") or {}
        score = 0.0
        matched: list[str] = []

        for code, w in (weights.get("production") or {}).items():
            if code in change_set:
                score += float(w)
                matched.append(PRODUCTION_LABELS.get(code, code))

        for code, w in (weights.get("symptoms") or {}).items():
            if code in symptom_set:
                score += float(w)
                matched.append(SYMPTOMS.get(code, code))

        heat_min = weights.get("weather_heat_c_min")
        if heat_min is not None and temp_max_c is not None and float(temp_max_c) >= float(heat_min):
            score += float(weights.get("weather_heat_weight", 0.0))
            matched.append(f"Suhu panas ({float(temp_max_c):.1f}°C)")

        bio_min = weights.get("biosecurity_gap_days_min")
        if (
            bio_min is not None
            and days_since_disinfection is not None
            and int(days_since_disinfection) >= int(bio_min)
        ):
            score += float(weights.get("biosecurity_gap_weight", 0.0))
            matched.append(f"Disinfeksi terakhir {int(days_since_disinfection)} hari lalu")

        vax_max = weights.get("recent_vaccination_days_max")
        if (
            vax_max is not None
            and days_since_vaccination is not None
            and 0 <= int(days_since_vaccination) <= int(vax_max)
        ):
            score += float(weights.get("recent_vaccination_weight", 0.0))
            matched.append(f"Baru divaksin {int(days_since_vaccination)} hari lalu")

        if score > 0:
            scored.append(
                {
                    "code": cond["code"],
                    "name_id": cond["name_id"],
                    "category": cond["category"],
                    "summary_id": cond["summary_id"],
                    "raw_score": round(score, 2),
                    "matched_signs": matched,
                }
            )

    scored.sort(key=lambda item: (-item["raw_score"], item["code"]))
    top = scored[:top_n]
    total = sum(item["raw_score"] for item in top) or 1.0
    causes = [
        {
            "code": item["code"],
            "name_id": item["name_id"],
            "category": item["category"],
            "summary_id": item["summary_id"],
            "relative_score": round(item["raw_score"] / total * 100.0, 1),
            "matched_signs": item["matched_signs"],
        }
        for item in top
    ]

    return {
        "heading": HEADING_ID,
        "disclaimer": DISCLAIMER_ID,
        "draft_notice": DRAFT_BANNER_ID if is_draft_kb(data) else "",
        "urgent_notice": URGENT_BANNER_ID if urgent else "",
        "urgent_mortality": urgent,
        "kb_status": str(data.get("status") or ""),
        "reviewed_by": str(data.get("reviewed_by") or ""),
        "causes": causes,
    }
