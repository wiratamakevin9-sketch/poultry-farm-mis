"""UC7/UC8 Production anomaly detection evaluator and lightweight per-farm JSON model builder.

IMPORTANT: `evaluate_anomaly` MUST match `frontend/src/lib/anomaly.ts` identically.
Both are verified against the shared fixture `backend/ml/anomaly_vectors.json`.
No Gemini calls here; everything runs deterministically and offline-capable.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import math
import statistics
from typing import Any

FALLBACK_MODEL_VERSION = "fallback-rules-v1"

DEFAULT_THRESHOLDS: dict[str, float] = {
    "hdp_warn_drop": 4.0,  # percentage points below expected
    "hdp_crit_drop": 7.0,
    "feed_warn_drop_pct": 7.0,  # % below expected feed/bird
    "feed_crit_drop_pct": 15.0,
    "dead_min_count": 5,  # at least 5 dead birds
    "dead_warn_mult": 2.5,  # >= 2.5x 7-day average
    "dead_crit_mult": 4.0,  # >= 4.0x 7-day average (or >= 10 birds)
    "dead_crit_count": 10,
    "z_warn": 3.0,  # robust z-score warning threshold when model stats available
    "z_crit": 4.5,
    "heat_temp_c": 33.0,  # above this temp, mild feed drop allowance applies
    "heat_feed_g_per_c": 1.5,
}


def _round2(value: float | None) -> float | None:
    if value is None:
        return None
    return round(float(value), 2)


def _median(values: list[float]) -> float:
    return float(statistics.median(values))


def _mad(values: list[float], med: float) -> float:
    deviations = [abs(v - med) for v in values]
    return float(statistics.median(deviations)) if deviations else 0.0


def evaluate_anomaly(
    record: dict[str, Any],
    recent_history: list[dict[str, Any]] | None = None,
    model: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Evaluate one daily record for production anomalies.

    Parameters
    ----------
    record:
        Dict with `house_id`, `hdp` (0-100), `feed_per_bird_g`, `dead`, `live_birds`,
        and optional `temp_max_c`.
    recent_history:
        Up to 7 preceding daily records for the same house/flock, each having
        `hdp`, `feed_per_bird_g`, `dead`.
    model:
        Optional downloaded JSON model from GET /api/models/anomaly/latest.
    """
    history = recent_history or []
    thresholds = {**DEFAULT_THRESHOLDS, **((model or {}).get("thresholds") or {})}
    house_id = str(record.get("house_id") or "")
    flock_stats = ((model or {}).get("flocks") or {}).get(house_id)

    hdp = float(record.get("hdp") or 0.0)
    feed_g = float(record.get("feed_per_bird_g") or 0.0)
    dead = int(record.get("dead") or 0)
    temp_max_c = record.get("temp_max_c")
    temp_val = float(temp_max_c) if temp_max_c is not None else None

    # Expected baselines: prefer 7-day rolling history if >= 3 days, else model flock median.
    use_model_stats = bool(flock_stats and int(flock_stats.get("days", 0)) >= 7)
    model_version = str((model or {}).get("version") or FALLBACK_MODEL_VERSION)

    if len(history) >= 3:
        expected_hdp = sum(float(r["hdp"]) for r in history) / len(history)
        expected_feed_g = sum(float(r["feed_per_bird_g"]) for r in history) / len(history)
        deaths_7d_avg = sum(int(r["dead"]) for r in history) / len(history)
    elif use_model_stats:
        expected_hdp = float(flock_stats["hdp_median"])
        expected_feed_g = float(flock_stats["feed_median"])
        deaths_7d_avg = float(flock_stats.get("deaths_avg", 0.0))
    else:
        expected_hdp = None
        expected_feed_g = None
        deaths_7d_avg = (
            sum(int(r["dead"]) for r in history) / len(history) if history else 0.0
        )

    # Weather heat adjustment for feed intake (Bali hot days >= 33 C)
    adjusted_expected_feed_g = expected_feed_g
    if (
        adjusted_expected_feed_g is not None
        and temp_val is not None
        and temp_val > thresholds["heat_temp_c"]
    ):
        heat_drop = (temp_val - thresholds["heat_temp_c"]) * thresholds["heat_feed_g_per_c"]
        adjusted_expected_feed_g = max(40.0, adjusted_expected_feed_g - heat_drop)

    changes: list[str] = []
    severity_rank = 0  # 0 NONE, 1 WARNING, 2 CRITICAL
    score_parts: list[float] = []

    hdp_drop = (expected_hdp - hdp) if expected_hdp is not None else 0.0
    feed_drop_pct = (
        ((adjusted_expected_feed_g - feed_g) / adjusted_expected_feed_g) * 100.0
        if (adjusted_expected_feed_g and adjusted_expected_feed_g > 0)
        else 0.0
    )

    # 1. HDP drop check (PRD rule + robust z-score)
    hdp_z = 0.0
    if use_model_stats and expected_hdp is not None:
        hdp_mad = max(float(flock_stats.get("hdp_mad", 0.0)), 1.0)
        hdp_z = (expected_hdp - hdp) / (1.4826 * hdp_mad)

    if hdp_drop >= thresholds["hdp_crit_drop"] or (
        use_model_stats and hdp_drop >= thresholds["hdp_warn_drop"] and hdp_z >= thresholds["z_crit"]
    ):
        changes.append("HDP_DROP")
        severity_rank = max(severity_rank, 2)
        score_parts.append(max(hdp_drop / thresholds["hdp_warn_drop"], hdp_z))
    elif hdp_drop >= thresholds["hdp_warn_drop"] or (
        use_model_stats and hdp_drop >= 3.0 and hdp_z >= thresholds["z_warn"]
    ):
        changes.append("HDP_DROP")
        severity_rank = max(severity_rank, 1)
        score_parts.append(max(hdp_drop / thresholds["hdp_warn_drop"], hdp_z))

    # 2. Feed per bird drop check (PRD rule + robust z-score)
    feed_z = 0.0
    if use_model_stats and adjusted_expected_feed_g is not None:
        feed_mad = max(float(flock_stats.get("feed_mad", 0.0)), 2.0)
        feed_z = (adjusted_expected_feed_g - feed_g) / (1.4826 * feed_mad)

    if feed_drop_pct >= thresholds["feed_crit_drop_pct"] or (
        use_model_stats
        and feed_drop_pct >= thresholds["feed_warn_drop_pct"]
        and feed_z >= thresholds["z_crit"]
    ):
        changes.append("FEED_DROP")
        severity_rank = max(severity_rank, 2)
        score_parts.append(max(feed_drop_pct / thresholds["feed_warn_drop_pct"], feed_z))
    elif feed_drop_pct >= thresholds["feed_warn_drop_pct"] or (
        use_model_stats and feed_drop_pct >= 5.5 and feed_z >= thresholds["z_warn"]
    ):
        changes.append("FEED_DROP")
        severity_rank = max(severity_rank, 1)
        score_parts.append(max(feed_drop_pct / thresholds["feed_warn_drop_pct"], feed_z))

    # 3. Mortality spike check (PRD rule: >= 2.5x 7-day avg AND >= 5 birds)
    dead_ratio = (dead / deaths_7d_avg) if deaths_7d_avg > 0 else float(dead)
    if dead >= int(thresholds["dead_min_count"]) and (
        deaths_7d_avg == 0 or dead >= thresholds["dead_warn_mult"] * deaths_7d_avg
    ):
        changes.append("MORTALITY_SPIKE")
        if dead >= int(thresholds["dead_crit_count"]) or (
            deaths_7d_avg > 0 and dead >= thresholds["dead_crit_mult"] * deaths_7d_avg
        ):
            severity_rank = max(severity_rank, 2)
        else:
            severity_rank = max(severity_rank, 1)
        score_parts.append(min(10.0, dead_ratio))

    severity = "CRITICAL" if severity_rank == 2 else ("WARNING" if severity_rank == 1 else "NONE")
    score = round(max(score_parts), 2) if score_parts else 0.0

    return {
        "triggered": severity_rank > 0,
        "severity": severity,
        "score": score,
        "changes": changes,
        "metrics": {
            "hdp": _round2(hdp),
            "expected_hdp": _round2(expected_hdp),
            "hdp_drop": _round2(hdp_drop) if expected_hdp is not None else None,
            "feed_per_bird_g": _round2(feed_g),
            "expected_feed_g": _round2(adjusted_expected_feed_g),
            "feed_drop_pct": _round2(feed_drop_pct) if adjusted_expected_feed_g is not None else None,
            "dead": dead,
            "deaths_7d_avg": _round2(deaths_7d_avg),
            "temp_max_c": _round2(temp_val),
        },
        "model_version": model_version,
    }


def summarize_changes_id(result: dict[str, Any]) -> str:
    """Human-readable Bahasa Indonesia summary of why an alert triggered."""
    changes = result.get("changes") or []
    m = result.get("metrics") or {}
    parts: list[str] = []
    if "HDP_DROP" in changes:
        drop = m.get("hdp_drop")
        parts.append(f"Produksi telur (HDP) turun {drop:.1f}% dari kebiasaan" if drop is not None else "Produksi telur turun")
    if "FEED_DROP" in changes:
        drop = m.get("feed_drop_pct")
        parts.append(f"Pakan per ekor turun {drop:.1f}%" if drop is not None else "Konsumsi pakan turun")
    if "MORTALITY_SPIKE" in changes:
        parts.append(f"Kematian ayam melonjak ({m.get('dead', 0)} ekor)")
    return "; ".join(parts) if parts else "Perubahan produksi terdeteksi"


def build_farm_model_json(
    records_by_house: dict[str, list[dict[str, Any]]],
    version: str | None = None,
    method: str = "robust_zscore_mad",
    false_alarm_adjust: int = 0,
) -> dict[str, Any]:
    """Build a compact (< 100 KB) per-farm JSON anomaly model from historical records."""
    now = datetime.now(timezone.utc)
    ver = version or f"farm-rz-{now.strftime('%Y%m%d%H%M%S')}"
    flocks: dict[str, dict[str, Any]] = {}

    for house_id, rows in records_by_house.items():
        if not rows:
            continue
        hdps = [float(r["hdp"]) for r in rows if r.get("hdp") is not None]
        feeds = [float(r["feed_per_bird_g"]) for r in rows if r.get("feed_per_bird_g") is not None]
        deads = [int(r["dead"]) for r in rows if r.get("dead") is not None]
        if not hdps or not feeds:
            continue
        hdp_med = _median(hdps)
        feed_med = _median(feeds)
        flocks[str(house_id)] = {
            "days": len(rows),
            "hdp_median": round(hdp_med, 2),
            "hdp_mad": round(_mad(hdps, hdp_med), 2),
            "feed_median": round(feed_med, 2),
            "feed_mad": round(_mad(feeds, feed_med), 2),
            "deaths_avg": round(sum(deads) / len(deads), 2) if deads else 0.0,
        }

    thresholds = dict(DEFAULT_THRESHOLDS)
    # If owner/vet confirmed false alarms, gently widen z_warn (capped at 4.0) on retrain.
    if false_alarm_adjust > 0:
        thresholds["z_warn"] = round(min(4.0, thresholds["z_warn"] + 0.15 * false_alarm_adjust), 2)

    payload = {
        "version": ver,
        "trained_at": now.isoformat(),
        "method": method,
        "thresholds": thresholds,
        "flocks": flocks,
    }
    # Sanity guard: keep exported JSON strictly < 100 KB (PRD requirement).
    encoded = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    assert len(encoded) < 100 * 1024, f"Model JSON exceeded 100 KB ({len(encoded)} bytes)"
    return payload
