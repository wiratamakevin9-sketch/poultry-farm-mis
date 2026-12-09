"""Database service helpers for UC7 anomaly model training and UC8 alert deduplication."""

from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.anomaly import build_farm_model_json, evaluate_anomaly, summarize_changes_id
from app.models import Alert, AnomalyModel, ChickenHouse, DailyRecord, DailyWeather, Flock
from app.records import live_birds_on


def _record_metrics(db: Session, rec: DailyRecord) -> dict:
    live = live_birds_on(db, rec.flock_id, rec.record_date)
    total_eggs = rec.eggs_good + rec.eggs_cracked + rec.eggs_dirty + rec.eggs_rejected
    hdp = (total_eggs / live * 100.0) if live > 0 else 0.0
    feed_g = (float(rec.feed_kg) * 1000.0 / live) if live > 0 else 0.0
    return {
        "house_id": str(rec.house_id),
        "hdp": hdp,
        "feed_per_bird_g": feed_g,
        "dead": rec.dead,
        "live_birds": live,
    }


def latest_model_for_farm(db: Session, farm_id: uuid.UUID) -> dict:
    """Return latest stored model JSON for this farm, or a lightweight default."""
    row = db.scalar(
        select(AnomalyModel)
        .where(AnomalyModel.farm_id == farm_id)
        .order_by(AnomalyModel.trained_at.desc())
        .limit(1)
    )
    if row is not None:
        return row.model_json
    return build_farm_model_json({}, version="fallback-rules-v1")


def retrain_farm_model(
    db: Session,
    farm_id: uuid.UUID,
    created_by: uuid.UUID | None = None,
    false_alarm_adjust: int = 0,
) -> AnomalyModel:
    """Train a fresh per-farm JSON anomaly model from the farm's active daily records."""
    records = list(
        db.scalars(
            select(DailyRecord)
            .where(DailyRecord.farm_id == farm_id, DailyRecord.deleted_at.is_(None))
            .order_by(DailyRecord.record_date.asc())
        )
    )
    by_house: dict[str, list[dict]] = {}
    for rec in records:
        by_house.setdefault(str(rec.house_id), []).append(_record_metrics(db, rec))

    model_json = build_farm_model_json(
        by_house,
        false_alarm_adjust=false_alarm_adjust,
    )
    model_row = AnomalyModel(
        farm_id=farm_id,
        version=model_json["version"],
        method=model_json["method"],
        model_json=model_json,
        metrics_json={
            "houses_trained": len(model_json["flocks"]),
            "records_used": len(records),
            "false_alarm_adjust": false_alarm_adjust,
        },
        created_by=created_by,
    )
    db.add(model_row)
    db.flush()
    return model_row


def evaluate_and_upsert_alert(db: Session, rec: DailyRecord) -> Alert | None:
    """Run UC8 on one accepted DailyRecord and create/update a deduplicated Alert by record_id."""
    if rec.deleted_at is not None:
        return None
    since = rec.record_date - timedelta(days=7)
    prev_rows = list(
        db.scalars(
            select(DailyRecord)
            .where(
                DailyRecord.farm_id == rec.farm_id,
                DailyRecord.house_id == rec.house_id,
                DailyRecord.flock_id == rec.flock_id,
                DailyRecord.deleted_at.is_(None),
                DailyRecord.record_date >= since,
                DailyRecord.record_date < rec.record_date,
            )
            .order_by(DailyRecord.record_date.asc())
        )
    )
    history = [_record_metrics(db, r) for r in prev_rows]
    cur = _record_metrics(db, rec)
    weather = db.scalar(
        select(DailyWeather).where(
            DailyWeather.farm_id == rec.farm_id,
            DailyWeather.weather_date == rec.record_date,
        )
    )
    if weather is not None and weather.temp_max_c is not None:
        cur["temp_max_c"] = weather.temp_max_c

    model_json = latest_model_for_farm(db, rec.farm_id)
    result = evaluate_anomaly(cur, history, model_json)

    existing = db.scalar(
        select(Alert).where(Alert.farm_id == rec.farm_id, Alert.record_id == rec.id)
    )
    if not result["triggered"]:
        # If an edit fixed a typo so the record is no longer anomalous and alert is still NEW, remove it.
        if existing is not None and existing.status == "NEW":
            db.delete(existing)
        return None

    summary = summarize_changes_id(result)
    if existing is not None:
        existing.severity = result["severity"]
        existing.summary = summary
        existing.score = result["score"]
        existing.changes_json = result["changes"]
        existing.metrics_json = result["metrics"]
        existing.model_version = result["model_version"]
        return existing

    alert = Alert(
        farm_id=rec.farm_id,
        house_id=rec.house_id,
        flock_id=rec.flock_id,
        record_id=rec.id,
        record_date=rec.record_date,
        severity=result["severity"],
        status="NEW",
        summary=summary,
        score=result["score"],
        changes_json=result["changes"],
        metrics_json=result["metrics"],
        model_version=result["model_version"],
    )
    db.add(alert)
    db.flush()
    return alert


def farm_alerts_serialized(db: Session, farm_id: uuid.UUID, limit: int = 50) -> list[dict]:
    rows = list(
        db.scalars(
            select(Alert)
            .where(Alert.farm_id == farm_id)
            .order_by(Alert.record_date.desc(), Alert.created_at.desc())
            .limit(limit)
        )
    )
    house_names = {
        h.id: h.name
        for h in db.scalars(select(ChickenHouse).where(ChickenHouse.farm_id == farm_id))
    }
    return [
        {
            "id": str(a.id),
            "house_id": str(a.house_id),
            "house_name": house_names.get(a.house_id, ""),
            "flock_id": str(a.flock_id),
            "record_id": str(a.record_id),
            "record_date": a.record_date.isoformat(),
            "severity": a.severity,
            "status": a.status,
            "summary": a.summary,
            "score": a.score,
            "changes": a.changes_json,
            "metrics": a.metrics_json,
            "model_version": a.model_version,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]
