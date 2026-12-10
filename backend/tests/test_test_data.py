from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_owner_seed_dummy_populates_farm_for_owner_and_workers(client: TestClient):
    owner = auth_headers(client, "pemilik")
    worker1 = auth_headers(client, "pekerja1")
    worker2 = auth_headers(client, "pekerja2")

    res = client.post("/api/test-data/seed-dummy", headers=owner)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["action"] == "seed_dummy"
    assert body["data_epoch"] == 1
    assert body["summary"]["records"] == 28 * 4
    assert body["summary"]["alerts"] >= 1
    assert body["summary"]["feed_batches"] == 2
    assert body["summary"]["sales"] == 5
    assert body["summary"]["vaccinations"] == 2
    assert body["summary"]["treatments"] == 1
    assert body["summary"]["biosecurity"] == 3
    assert body["summary"]["observations"] == 2

    # Owner endpoints see the seeded data.
    assert len(client.get("/api/records", headers=owner).json()) == 28 * 4
    assert len(client.get("/api/alerts", headers=owner).json()) >= 1
    assert len(client.get("/api/health-observations", headers=owner).json()) == 2
    assert len(client.get("/api/stock/feed/batches", headers=owner).json()) == 2
    assert len(client.get("/api/sales", headers=owner).json()) == 5

    # Workers also receive records, tasks, observations, batches, and updated data_epoch via sync/pull.
    pull1 = client.get("/api/sync/pull?since=0", headers=worker1).json()
    assert pull1["data_epoch"] == 1
    assert len(pull1["records"]) == 28 * 4
    assert len(pull1["vaccinations"]) == 2
    assert len(pull1["treatments_today"]) == 1
    assert len(pull1["observations"]) == 1
    assert len(pull1["feed_batches"]) == 2
    assert len(pull1["alerts"]) >= 1

    pull2 = client.get("/api/sync/pull?since=0", headers=worker2).json()
    assert pull2["data_epoch"] == 1
    assert len(pull2["observations"]) == 1


def test_worker_can_seed_and_reset_and_keeps_accounts_and_houses(client: TestClient):
    owner = auth_headers(client, "pemilik")
    worker = auth_headers(client, "pekerja1")

    # Worker can trigger dummy data seeding too.
    seeded = client.post("/api/test-data/seed-dummy", headers=worker)
    assert seeded.status_code == 200, seeded.text
    epoch1 = seeded.json()["data_epoch"]
    assert len(client.get("/api/records", headers=owner).json()) == 28 * 4

    # Worker (or owner) can reset all operational data for the farm.
    reset = client.post("/api/test-data/reset", headers=worker)
    assert reset.status_code == 200, reset.text
    assert reset.json()["data_epoch"] == epoch1 + 1
    assert reset.json()["deleted"]["daily_records"] == 28 * 4

    # Operational tables are now empty for both owner and worker.
    assert client.get("/api/records", headers=owner).json() == []
    assert client.get("/api/alerts", headers=owner).json() == []
    assert client.get("/api/health-observations", headers=owner).json() == []
    assert client.get("/api/sales", headers=owner).json() == []
    assert client.get("/api/stock/feed/batches", headers=owner).json() == []
    assert client.get("/api/vaccinations", headers=owner).json() == []
    assert client.get("/api/treatments", headers=owner).json() == []

    pull = client.get("/api/sync/pull?since=0", headers=worker).json()
    assert pull["data_epoch"] == epoch1 + 1
    assert pull["records"] == []
    assert pull["observations"] == []
    assert pull["vaccinations"] == []
    assert pull["treatments_today"] == []

    # Accounts, farm profile, and houses/flocks are preserved.
    assert len(client.get("/api/users", headers=owner).json()) == 3
    houses = client.get("/api/houses", headers=owner).json()
    assert len(houses) == 4
    assert all(h["active_flock"] is not None for h in houses)


def test_test_data_operations_are_strictly_isolated_per_farm(client: TestClient):
    farm_a = auth_headers(client, "pemilik")
    assert client.post("/api/test-data/seed-dummy", headers=farm_a).status_code == 200
    farm_a_records_before = len(client.get("/api/records", headers=farm_a).json())
    assert farm_a_records_before > 0

    # Register a second independent farm B.
    reg = client.post(
        "/api/auth/register",
        json={
            "farm_name": "Peternakan B",
            "owner_name": "Pemilik B",
            "username": "pemilik_b",
            "password": "password123",
        },
    )
    assert reg.status_code == 201, reg.text
    farm_b = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Farm B seeds dummy data (automatically creates houses if none exist) and then resets.
    seed_b = client.post("/api/test-data/seed-dummy", headers=farm_b)
    assert seed_b.status_code == 200, seed_b.text
    assert len(client.get("/api/records", headers=farm_b).json()) == 28 * 4

    reset_b = client.post("/api/test-data/reset", headers=farm_b)
    assert reset_b.status_code == 200, reset_b.text
    assert client.get("/api/records", headers=farm_b).json() == []

    # Farm A must remain completely untouched.
    assert len(client.get("/api/records", headers=farm_a).json()) == farm_a_records_before
