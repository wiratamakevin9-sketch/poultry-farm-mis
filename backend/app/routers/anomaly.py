"""UC7 & UC8 endpoints: anomaly model download/retrain and anomaly alerts."""

from __future__ import annotations

from fastapi import APIRouter

from app.anomaly_service import (
    farm_alerts_serialized,
    latest_model_for_farm,
    retrain_farm_model,
)
from app.deps import CurrentUser, DbSession, OwnerUser

router = APIRouter(prefix="/api", tags=["anomaly"])


@router.get("/models/anomaly/latest")
def get_latest_anomaly_model(user: CurrentUser, db: DbSession) -> dict:
    """Download the farm's lightweight (< 100 KB) JSON anomaly model for offline evaluation."""
    return latest_model_for_farm(db, user.farm_id)


@router.post("/models/anomaly/retrain")
def retrain_anomaly_model(owner: OwnerUser, db: DbSession) -> dict:
    """Owner-only on-demand retraining of the farm's anomaly detection model."""
    row = retrain_farm_model(db, owner.farm_id, created_by=owner.id)
    db.commit()
    db.refresh(row)
    return {
        "id": str(row.id),
        "version": row.version,
        "method": row.method,
        "trained_at": row.trained_at.isoformat(),
        "metrics": row.metrics_json,
        "model": row.model_json,
    }


@router.get("/alerts")
def list_alerts(user: CurrentUser, db: DbSession) -> list[dict]:
    """List production anomaly alerts scoped to the user's farm."""
    return farm_alerts_serialized(db, user.farm_id)
