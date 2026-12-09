"""UC7 Training & comparison pipeline: Robust Z-Score (MAD) vs Isolation Forest.

Usage (synthetic data for development / pipeline verification):
    cd backend
    uv run python -m ml.train_anomaly --out-doc ../docs/model-evaluation.md

Usage (real vet-labelled CSV data):
    cd backend
    uv run python -m ml.train_anomaly --csv path/to/real_labelled.csv --out-model model.json --out-doc ../docs/model-evaluation.md
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from app.anomaly import build_farm_model_json, evaluate_anomaly
from ml.synthetic import generate_synthetic_farm_data


def _compute_metrics(y_true: np.ndarray, y_pred: np.ndarray, total_flock_days: int) -> dict:
    tp = int(((y_true == 1) & (y_pred == 1)).sum())
    fp = int(((y_true == 0) & (y_pred == 1)).sum())
    fn = int(((y_true == 1) & (y_pred == 0)).sum())
    tn = int(((y_true == 0) & (y_pred == 0)).sum())
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    flock_months = max(total_flock_days / 30.0, 1e-6)
    false_alarms_per_flock_month = fp / flock_months
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "recall": round(recall, 4),
        "precision": round(precision, 4),
        "false_alarms_per_flock_month": round(false_alarms_per_flock_month, 2),
        "flock_months": round(flock_months, 2),
    }


def run_comparison(df: pd.DataFrame) -> tuple[dict, dict, dict]:
    """Compare Robust Z-Score (MAD) baseline vs Isolation Forest on time-ordered split."""
    df = df.sort_values(["house_id", "record_date"]).reset_index(drop=True)

    # First 50% of days per house = training baseline; last 50% = test set.
    train_parts = []
    test_parts = []
    for _, grp in df.groupby("house_id"):
        cut = max(14, len(grp) // 2)
        train_parts.append(grp.iloc[:cut])
        test_parts.append(grp.iloc[cut:])
    train_df = pd.concat(train_parts, ignore_index=True)
    test_df = pd.concat(test_parts, ignore_index=True)

    # 1. Build portable JSON model from training split (normal days or full history)
    by_house: dict[str, list[dict]] = {}
    for hid, grp in train_df.groupby("house_id"):
        by_house[str(hid)] = grp[["hdp", "feed_per_bird_g", "dead"]].to_dict("records")
    model_json = build_farm_model_json(by_house, version="eval-rz-v1")

    # Evaluate Method A: Robust Z-Score (MAD) + rolling history + weather heat adjustment
    rz_preds = []
    for hid, grp in df.groupby("house_id"):
        cut = max(14, len(grp) // 2)
        rows = grp.to_dict("records")
        for idx in range(cut, len(rows)):
            hist = rows[max(0, idx - 7) : idx]
            res = evaluate_anomaly(rows[idx], hist, model_json)
            rz_preds.append(1 if res["triggered"] else 0)
    rz_metrics = _compute_metrics(
        test_df["is_anomaly"].to_numpy(), np.array(rz_preds), len(test_df)
    )

    # Evaluate Method B: Isolation Forest on engineered rolling deviation features
    def _features(frame: pd.DataFrame) -> pd.DataFrame:
        feats = []
        for _, grp in frame.groupby("house_id"):
            g = grp.copy()
            g["hdp_roll7"] = g["hdp"].shift(1).rolling(7, min_periods=3).mean().bfill()
            g["feed_roll7"] = g["feed_per_bird_g"].shift(1).rolling(7, min_periods=3).mean().bfill()
            g["dead_roll7"] = g["dead"].shift(1).rolling(7, min_periods=3).mean().bfill()
            g["hdp_delta"] = g["hdp"] - g["hdp_roll7"]
            g["feed_delta_pct"] = (g["feed_per_bird_g"] - g["feed_roll7"]) / g["feed_roll7"].clip(lower=1.0) * 100.0
            g["dead_excess"] = g["dead"] - g["dead_roll7"]
            g["temp_heat"] = (g["temp_max_c"].fillna(31.0) - 33.0).clip(lower=0.0)
            feats.append(g)
        return pd.concat(feats, ignore_index=True)

    feat_df = _features(df)
    feat_cols = ["hdp_delta", "feed_delta_pct", "dead_excess", "temp_heat"]
    tr_idx = []
    te_idx = []
    for _, grp in feat_df.groupby("house_id"):
        cut = max(14, len(grp) // 2)
        tr_idx.extend(grp.index[:cut].tolist())
        te_idx.extend(grp.index[cut:].tolist())

    iso = IsolationForest(n_estimators=150, contamination=0.06, random_state=42)
    iso.fit(feat_df.loc[tr_idx, feat_cols])
    iso_raw = iso.predict(feat_df.loc[te_idx, feat_cols])
    iso_preds = (iso_raw == -1).astype(int)
    iso_metrics = _compute_metrics(
        feat_df.loc[te_idx, "is_anomaly"].to_numpy(), iso_preds, len(te_idx)
    )

    return model_json, rz_metrics, iso_metrics


def render_evaluation_doc(
    rz_metrics: dict,
    iso_metrics: dict,
    model_size_bytes: int,
    is_synthetic: bool,
) -> str:
    tag = (
        " **(synthetic, not evidence for the PRD targets)**"
        if is_synthetic
        else " **(real farm labelled data)**"
    )
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return f"""# Production Anomaly Detection & Disease Ranking Model Evaluation

Generated: {now}

> **Data provenance notice:** {"All metrics in this file were computed on **SYNTHETIC** data generated by `backend/ml/synthetic.py` — **synthetic, not evidence for the PRD targets**. Re-run with real vet-labelled farm data using the command below before citing results in the final thesis report." if is_synthetic else "Computed on real vet-labelled farm data."}

## 1. UC7 / UC8 Production Anomaly Detection Comparison

PRD targets (section 1):
- Recall on real vet-labelled outbreaks: >= 80%
- False alarms per flock-month: <= 2.0
- Exported per-farm JSON model size: < 100 KB

| Method | Recall{tag} | Precision{tag} | False alarms / flock-month{tag} | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Robust Z-Score (MAD + rolling baseline + weather heat adj.)** *(selected for offline JSON export)* | {rz_metrics['recall'] * 100:.1f}% | {rz_metrics['precision'] * 100:.1f}% | {rz_metrics['false_alarms_per_flock_month']:.2f} | {rz_metrics['tp']} | {rz_metrics['fp']} | {rz_metrics['fn']} | {rz_metrics['tn']} |
| **Isolation Forest** (`scikit-learn`, rolling deltas + heat feature) | {iso_metrics['recall'] * 100:.1f}% | {iso_metrics['precision'] * 100:.1f}% | {iso_metrics['false_alarms_per_flock_month']:.2f} | {iso_metrics['tp']} | {iso_metrics['fp']} | {iso_metrics['fn']} | {iso_metrics['tn']} |

- Exported model JSON size: **{model_size_bytes} bytes** (< 100 KB limit).
- Why Robust Z-Score (MAD) is exported to phones: interpretable per-flock baselines (median + MAD), deterministic parity between Python (`backend/app/anomaly.py`) and TypeScript (`frontend/src/lib/anomaly.ts`), tiny JSON payload, and safe fallback to PRD thresholds when a flock has fewer than 7 days of history.

## 2. How to Run on Real Labelled Farm Data

Prepare a CSV file with one row per house per day and these columns:

```csv
house_id,flock_id,record_date,flock_age_weeks,live_birds,eggs_total,feed_kg,dead,hdp,feed_per_bird_g,mortality_pct,temp_max_c,is_anomaly,anomaly_type
kandang-1,flock-1,2026-08-01,32.0,4500,3960,504.0,1,88.0,112.0,0.0222,31.2,0,NONE
kandang-1,flock-1,2026-08-02,32.14,4499,3510,498.0,2,78.02,110.69,0.0445,31.5,1,HDP_DROP
```

- `is_anomaly`: `1` if the veterinarian / farm owner labelled that day as a real production/health event, `0` otherwise.
- `temp_max_c`: daily maximum temperature in Celsius (may be left blank if unavailable).

Run the reproducible evaluation command:

```bash
cd backend
uv run python -m ml.train_anomaly --csv path/to/real_labelled.csv --out-doc ../docs/model-evaluation.md
```
"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Train & compare UC7 anomaly detection models.")
    parser.add_argument("--csv", type=Path, default=None, help="Path to real vet-labelled CSV.")
    parser.add_argument("--out-model", type=Path, default=None, help="Optional path to save exported JSON model.")
    parser.add_argument("--out-doc", type=Path, default=None, help="Optional path to write evaluation markdown.")
    args = parser.parse_args()

    if args.csv is not None:
        df = pd.read_csv(args.csv)
        is_synthetic = False
    else:
        df = generate_synthetic_farm_data()
        is_synthetic = True

    model_json, rz_metrics, iso_metrics = run_comparison(df)
    model_bytes = json.dumps(model_json, separators=(",", ":")).encode("utf-8")

    if args.out_model:
        args.out_model.write_text(json.dumps(model_json, indent=2), encoding="utf-8")

    doc = render_evaluation_doc(rz_metrics, iso_metrics, len(model_bytes), is_synthetic)
    if args.out_doc:
        args.out_doc.write_text(doc, encoding="utf-8")

    print(
        json.dumps(
            {
                "data_origin": "SYNTHETIC" if is_synthetic else "REAL_CSV",
                "model_size_bytes": len(model_bytes),
                "robust_zscore": rz_metrics,
                "isolation_forest": iso_metrics,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
