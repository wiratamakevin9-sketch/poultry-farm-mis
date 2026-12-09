"""Phase 2 tests: UC14 Feed Batches (FIFO, per-batch stock & weighing) and UC4 Weather."""

from datetime import timedelta

from fastapi.testclient import TestClient

from app import weather as weather_svc
from app.farm_time import farm_today
from tests.test_stock import record

TODAY = farm_today()
YESTERDAY = TODAY - timedelta(days=1)
TWO_DAYS_AGO = TODAY - timedelta(days=2)


def add_batch(client: TestClient, headers: dict, **overrides) -> dict:
    payload = {
        "feed_type": "Layer CP-124",
        "supplier": "PT Pakan Bali",
        "batch_code": "LOT-01",
        "received_date": TWO_DAYS_AGO.isoformat(),
        "quantity_kg": "1000",
        "price_total": "7500000",
        "notes": "",
    } | overrides
    res = client.post("/api/stock/feed/batches", headers=headers, json=payload)
    assert res.status_code == 201, res.text
    return res.json()


def test_fifo_and_explicit_batch_selection(
    client: TestClient, owner_headers: dict, worker_headers: dict
) -> None:
    b1 = add_batch(
        client, owner_headers, batch_code="LOT-OLD", received_date=TWO_DAYS_AGO.isoformat(), quantity_kg="600"
    )
    b2 = add_batch(
        client, owner_headers, batch_code="LOT-NEW", received_date=YESTERDAY.isoformat(), quantity_kg="1000"
    )

    # Pull returns both batches with stock > 0 in FIFO order (oldest first)
    pull = client.get("/api/sync/pull", headers=worker_headers).json()
    assert [b["batch_code"] for b in pull["feed_batches"]] == ["LOT-OLD", "LOT-NEW"]

    # Record 1 explicitly picks the newer batch (LOT-NEW): 200 kg deducted from LOT-NEW
    record(client, worker_headers, 0, feed_kg=200, feed_batch_id=b2["id"])

    # Record 2 has no batch chosen: 700 kg deducted FIFO (600 from LOT-OLD -> 0, then 100 from LOT-NEW -> 700)
    record(client, worker_headers, 1, feed_kg=700)

    batches = client.get("/api/stock/feed/batches", headers=owner_headers).json()
    by_code = {b["batch_code"]: b for b in batches}
    assert float(by_code["LOT-OLD"]["remaining_kg"]) == 0.0
    assert float(by_code["LOT-NEW"]["remaining_kg"]) == 700.0

    # Next pull only sends batches with stock > 0
    pull2 = client.get("/api/sync/pull", headers=worker_headers).json()
    assert [b["batch_code"] for b in pull2["feed_batches"]] == ["LOT-NEW"]

    # Total stock matches 1600 - 900 = 700 kg
    feed = client.get("/api/stock/feed", headers=owner_headers).json()
    assert float(feed["stock_kg"]) == 700.0


def test_per_batch_weighing_correction(
    client: TestClient, owner_headers: dict, worker_headers: dict
) -> None:
    b1 = add_batch(client, owner_headers, batch_code="LOT-A", quantity_kg="500")
    res = client.post(
        f"/api/stock/feed/batches/{b1['id']}/count",
        headers=owner_headers,
        json={"counted_kg": "480", "reason": "Susut karung"},
    )
    assert res.status_code == 201, res.text
    assert float(res.json()["remaining_kg"]) == 480.0
    assert float(client.get("/api/stock/feed", headers=owner_headers).json()["stock_kg"]) == 480.0


def test_weather_fetched_on_sync_and_shown_on_records(
    client: TestClient, owner_headers: dict, worker_headers: dict, monkeypatch
) -> None:
    calls = []

    def fake_fetch(lat, lon, day, tz="Asia/Makassar"):
        calls.append((lat, lon, day))
        return {"temp_max_c": 32.4, "temp_min_c": 24.1, "humidity_pct": 78.0, "rain_mm": 4.2}

    monkeypatch.setattr(weather_svc, "fetch_open_meteo", fake_fetch)

    # Pushing a daily record triggers weather fetch for that day
    record(client, worker_headers, 0, feed_kg=500)
    assert len(calls) == 1

    # Owner records include the weather for that day
    recs = client.get("/api/records", headers=owner_headers).json()
    assert len(recs) == 1
    assert recs[0]["weather"]["temp_max_c"] == 32.4
    assert recs[0]["weather"]["rain_mm"] == 4.2

    # Subsequent pull reuses cached weather (no duplicate HTTP call for the same date)
    pull = client.get("/api/sync/pull", headers=worker_headers).json()
    assert len(calls) == 1
    assert any(w["weather_date"] == TODAY.isoformat() and w["temp_max_c"] == 32.4 for w in pull["weather"])


def test_weather_failure_never_blocks_sync(
    client: TestClient, worker_headers: dict, monkeypatch
) -> None:
    def boom(*args, **kwargs):
        raise RuntimeError("Open-Meteo down")

    monkeypatch.setattr(weather_svc, "fetch_open_meteo", boom)

    # Push & pull still succeed even when Open-Meteo throws
    record(client, worker_headers, 0, feed_kg=500)
    pull = client.get("/api/sync/pull", headers=worker_headers)
    assert pull.status_code == 200
    assert pull.json()["weather"] == []
