"""UC4 Weather service: fetches daily weather from Open-Meteo (no API key).

Failures are logged/ignored and never block record syncing.
"""

import json
import urllib.parse
import urllib.request
import uuid
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import DailyWeather, Farm


def fetch_open_meteo(
    latitude: float, longitude: float, day: date, timezone: str = "Asia/Makassar"
) -> dict[str, float | None] | None:
    """Fetch a single day's max/min temp, humidity, and rain from Open-Meteo."""
    if settings.weather_provider != "open-meteo":
        return None
    params = urllib.parse.urlencode(
        {
            "latitude": latitude,
            "longitude": longitude,
            "daily": "temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,precipitation_sum",
            "timezone": timezone,
            "start_date": day.isoformat(),
            "end_date": day.isoformat(),
        }
    )
    url = f"https://api.open-meteo.com/v1/forecast?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "poultry-farm-mis/1.0"})
    with urllib.request.urlopen(req, timeout=5) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    daily = data.get("daily") or {}
    if not daily.get("time"):
        return None

    def _first(key: str) -> float | None:
        vals = daily.get(key)
        if not vals or vals[0] is None:
            return None
        return round(float(vals[0]), 1)

    return {
        "temp_max_c": _first("temperature_2m_max"),
        "temp_min_c": _first("temperature_2m_min"),
        "humidity_pct": _first("relative_humidity_2m_mean"),
        "rain_mm": _first("precipitation_sum"),
    }


def ensure_weather(db: Session, farm_id: uuid.UUID, day: date) -> DailyWeather | None:
    """Return cached DailyWeather for (farm_id, day), or fetch once from Open-Meteo.

    Never raises on network errors so sync is never disrupted.
    """
    existing = db.scalar(
        select(DailyWeather).where(
            DailyWeather.farm_id == farm_id, DailyWeather.weather_date == day
        )
    )
    if existing is not None:
        return existing

    farm = db.get(Farm, farm_id)
    if farm is None or farm.latitude is None or farm.longitude is None:
        return None

    try:
        values = fetch_open_meteo(farm.latitude, farm.longitude, day, farm.timezone)
    except Exception:
        return None
    if not values:
        return None

    with db.begin_nested():
        weather = DailyWeather(
            farm_id=farm_id,
            weather_date=day,
            temp_max_c=values["temp_max_c"],
            temp_min_c=values["temp_min_c"],
            humidity_pct=values["humidity_pct"],
            rain_mm=values["rain_mm"],
        )
        db.add(weather)
        db.flush()
    return weather


def recent_weather(db: Session, farm_id: uuid.UUID, today: date, days: int = 14) -> list[DailyWeather]:
    since = today - timedelta(days=days - 1)
    return list(
        db.scalars(
            select(DailyWeather)
            .where(DailyWeather.farm_id == farm_id, DailyWeather.weather_date >= since)
            .order_by(DailyWeather.weather_date.desc())
        )
    )
