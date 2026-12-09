"""Database service helpers for UC7 anomaly model training, UC8 alerts, and UC9/UC10 ranking."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.anomaly import build_farm_model_json, evaluate_anomaly, summarize_changes_id
from app.disease_ranker import (
    DISCLAIMER_ID,
    DRAFT_BANNER_ID,
    HEADING_ID,
    URGENT_BANNER_ID,
    is_draft_kb,
    rank_probable_causes,
)
from app.models import (
    Alert,
    AlertFollowup,
    AnomalyModel,
    BiosecurityActivity,
    BiosecurityType,
    ChickenHouse,
    DailyRecord,
    DailyWeather,
    HealthObservation,
    VaccinationSchedule,
)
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


def latest_model_row_for_farm(db: Session, farm_id: uuid.UUID) -> AnomalyModel | None:
    return db.scalar(
        select(AnomalyModel)
        .where(AnomalyModel.farm_id == farm_id)
        .order_by(AnomalyModel.trained_at.desc())
        .limit(1)
    )


def retrain_farm_model(
    db: Session,
    farm_id: uuid.UUID,
    created_by: uuid.UUID | None = None,
    false_alarm_adjust: int | None = None,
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

    if false_alarm_adjust is None:
        false_alarm_adjust = int(
            db.scalar(
                select(func.count(Alert.id)).where(
                    Alert.farm_id == farm_id, Alert.outcome_code == "FALSE_ALARM"
                )
            )
            or 0
        )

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


def _house_context_for_ranking(
    db: Session, farm_id: uuid.UUID, house_id: uuid.UUID, ref_date
) -> tuple[list[str], int | None, int | None]:
    """Gather recent symptoms (7d), days since disinfection, and days since vaccination."""
    cutoff_dt = datetime.combine(ref_date - timedelta(days=7), datetime.min.time(), tzinfo=UTC)
    obs = list(
        db.scalars(
            select(HealthObservation).where(
                HealthObservation.farm_id == farm_id,
                HealthObservation.house_id == house_id,
                HealthObservation.observed_at >= cutoff_dt,
            )
        )
    )
    symptoms: list[str] = []
    for o in obs:
        symptoms.extend(o.symptoms or [])

    last_dis = db.scalar(
        select(func.max(BiosecurityActivity.performed_at)).where(
            BiosecurityActivity.farm_id == farm_id,
            BiosecurityActivity.activity_type == BiosecurityType.DISINFECTION,
            (BiosecurityActivity.house_id == house_id) | (BiosecurityActivity.house_id.is_(None)),
        )
    )
    days_since_dis = (ref_date - last_dis.date()).days if last_dis is not None else None

    last_vax = db.scalar(
        select(func.max(VaccinationSchedule.done_at)).where(
            VaccinationSchedule.farm_id == farm_id,
            VaccinationSchedule.house_id == house_id,
            VaccinationSchedule.done_at.is_not(None),
        )
    )
    days_since_vax = (ref_date - last_vax.date()).days if last_vax is not None else None
    return sorted(set(symptoms)), days_since_dis, days_since_vax


def evaluate_and_upsert_alert(db: Session, rec: DailyRecord) -> Alert | None:
    """Run UC8 + UC9 on one accepted DailyRecord and create/update a deduplicated Alert."""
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
        if existing is not None and existing.status == "NEW":
            db.delete(existing)
        return None

    symptoms, days_since_dis, days_since_vax = _house_context_for_ranking(
        db, rec.farm_id, rec.house_id, rec.record_date
    )
    ranked = rank_probable_causes(
        changes=result["changes"],
        symptoms=symptoms,
        dead=rec.dead,
        temp_max_c=cur.get("temp_max_c"),
        days_since_disinfection=days_since_dis,
        days_since_vaccination=days_since_vax,
    )

    summary = summarize_changes_id(result)
    if existing is not None:
        existing.severity = result["severity"]
        existing.summary = summary
        existing.score = result["score"]
        existing.changes_json = result["changes"]
        existing.metrics_json = result["metrics"]
        existing.model_version = result["model_version"]
        existing.ranked_causes_json = ranked["causes"]
        existing.urgent_mortality = ranked["urgent_mortality"]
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
        ranked_causes_json=ranked["causes"],
        urgent_mortality=ranked["urgent_mortality"],
    )
    db.add(alert)
    db.flush()
    return alert


def serialize_alert(
    db: Session,
    a: Alert,
    house_name: str | None = None,
    include_followups: bool = False,
) -> dict:
    if house_name is None:
        house = db.get(ChickenHouse, a.house_id)
        house_name = house.name if house else ""
    followups = []
    if include_followups:
        rows = db.scalars(
            select(AlertFollowup)
            .where(AlertFollowup.alert_id == a.id)
            .order_by(AlertFollowup.performed_at.desc())
        ).all()
        followups = [
            {
                "id": str(f.id),
                "action": f.action,
                "actor_name": f.actor_name,
                "performed_at": f.performed_at.isoformat(),
            }
            for f in rows
        ]
    return {
        "id": str(a.id),
        "house_id": str(a.house_id),
        "house_name": house_name,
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
        "ranked_causes": a.ranked_causes_json or [],
        "urgent_mortality": bool(a.urgent_mortality),
        "heading": HEADING_ID,
        "disclaimer": DISCLAIMER_ID,
        "draft_notice": DRAFT_BANNER_ID if is_draft_kb() else "",
        "urgent_notice": URGENT_BANNER_ID if a.urgent_mortality else "",
        "forwarded_via": a.forwarded_via,
        "vet_advice": a.vet_advice,
        "outcome_code": a.outcome_code,
        "outcome_note": a.outcome_note,
        "treatment_id": str(a.treatment_id) if a.treatment_id else None,
        "seen_at": a.seen_at.isoformat() if a.seen_at else None,
        "forwarded_at": a.forwarded_at.isoformat() if a.forwarded_at else None,
        "closed_at": a.closed_at.isoformat() if a.closed_at else None,
        "created_at": a.created_at.isoformat(),
        "followups": followups,
    }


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
    return [serialize_alert(db, a, house_names.get(a.house_id, "")) for a in rows]
