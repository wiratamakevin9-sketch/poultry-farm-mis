"""SYNTHETIC poultry farm data generator for UC7/UC8 development and pipeline testing.

IMPORTANT: Data generated here is 100% SYNTHETIC (not real farm records).
Any metric computed on this dataset is labelled "synthetic, not evidence for the PRD targets".
"""

from __future__ import annotations

from datetime import date, timedelta
import numpy as np
import pandas as pd


def generate_synthetic_farm_data(
    n_houses: int = 4,
    days_per_house: int = 120,
    seed: int = 42,
) -> pd.DataFrame:
    """Generate clearly labelled synthetic daily layer-flock records with injected anomalies.

    Returns a DataFrame with columns:
      house_id, flock_id, record_date, flock_age_weeks, live_birds,
      eggs_total, feed_kg, dead, hdp, feed_per_bird_g, mortality_pct,
      temp_max_c, is_anomaly, anomaly_type, data_origin
    """
    rng = np.random.default_rng(seed)
    start_day = date(2026, 6, 1)
    rows: list[dict] = []

    # Shared Bali-like weather across houses (29–35 C, with occasional heat waves >= 34 C).
    temps = 31.2 + rng.normal(0.0, 1.1, size=days_per_house)
    temps[45:49] += 3.2  # heat wave days 45..48

    for h in range(1, n_houses + 1):
        house_id = f"synthetic-house-{h}"
        flock_id = f"synthetic-flock-{h}"
        start_age_weeks = 24 + h * 4
        live_birds = 4500 + h * 250
        baseline_feed_g = 112.0 + rng.normal(0, 1.5)

        # Injected ground-truth anomaly episodes (2-3 day episodes per house)
        anomalies: dict[int, str] = {}
        anomalies[30] = "HDP_DROP"
        anomalies[31] = "HDP_DROP"
        anomalies[65] = "FEED_DROP"
        anomalies[66] = "FEED_DROP"
        anomalies[92] = "MORTALITY_SPIKE"
        anomalies[93] = "COMBINED_OUTBREAK"
        if h % 2 == 0:
            anomalies[108] = "HDP_DROP"

        for d in range(days_per_house):
            cur_date = start_day + timedelta(days=d)
            age_weeks = start_age_weeks + d / 7.0
            temp_c = float(round(temps[d], 1))

            # Typical commercial layer HDP curve peaking ~90% near 28 wks, declining ~0.25%/wk.
            expected_hdp = max(62.0, 91.0 - max(0.0, age_weeks - 28.0) * 0.25)
            hdp = expected_hdp + float(rng.normal(0.0, 0.9))

            # Mild heat slightly lowers feed intake (~1.5 g per degree above 33 C)
            heat_effect_g = max(0.0, temp_c - 33.0) * 1.5
            feed_g = baseline_feed_g - heat_effect_g + float(rng.normal(0.0, 1.6))

            dead = int(rng.poisson(1.1))

            anomaly_type = anomalies.get(d, "NONE")
            is_anomaly = 1 if anomaly_type != "NONE" else 0

            if anomaly_type == "HDP_DROP":
                hdp -= float(rng.uniform(6.5, 10.5))
            elif anomaly_type == "FEED_DROP":
                feed_g *= float(rng.uniform(0.80, 0.88))
            elif anomaly_type == "MORTALITY_SPIKE":
                dead += int(rng.integers(8, 18))
            elif anomaly_type == "COMBINED_OUTBREAK":
                hdp -= float(rng.uniform(8.0, 13.0))
                feed_g *= float(rng.uniform(0.75, 0.85))
                dead += int(rng.integers(10, 22))

            hdp = float(np.clip(hdp, 10.0, 100.0))
            feed_g = float(max(30.0, feed_g))
            dead = min(dead, live_birds)
            eggs_total = int(round(live_birds * hdp / 100.0))
            feed_kg = round(live_birds * feed_g / 1000.0, 2)
            mortality_pct = round((dead / live_birds) * 100.0, 4) if live_birds > 0 else 0.0

            rows.append(
                {
                    "house_id": house_id,
                    "flock_id": flock_id,
                    "record_date": cur_date.isoformat(),
                    "flock_age_weeks": round(age_weeks, 2),
                    "live_birds": live_birds,
                    "eggs_total": eggs_total,
                    "feed_kg": feed_kg,
                    "dead": dead,
                    "hdp": round(hdp, 2),
                    "feed_per_bird_g": round(feed_g, 2),
                    "mortality_pct": mortality_pct,
                    "temp_max_c": temp_c,
                    "is_anomaly": is_anomaly,
                    "anomaly_type": anomaly_type,
                    "data_origin": "SYNTHETIC",
                }
            )
            live_birds = max(1, live_birds - dead)

    return pd.DataFrame(rows)
