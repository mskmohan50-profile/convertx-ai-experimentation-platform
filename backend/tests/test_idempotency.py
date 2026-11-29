from fastapi.testclient import TestClient


def _setup_experiment(client: TestClient, auth_headers):
    page = client.post(
        "/api/v1/landing-pages",
        headers=auth_headers,
        json={"slug": f"idem-{__import__('uuid').uuid4().hex[:8]}", "title": "Idem", "status": "draft"},
    ).json()
    exp = client.post(
        "/api/v1/experiments",
        headers=auth_headers,
        json={
            "landing_page_id": page["id"],
            "name": "Idem Test",
            "metric_event_name": "signup_completed",
            "variant_keys": ["control", "treatment"],
        },
    ).json()["experiment"]
    return exp


def test_event_idempotency_single(client: TestClient, auth_headers):
    exp = _setup_experiment(client, auth_headers)
    payload = {
        "experiment_id": exp["id"],
        "visitor_key": "visitor-1",
        "event_name": "page_view",
        "idempotency_key": "idem-1",
        "variant_key": "control",
        "is_simulated": False,
    }
    r1 = client.post("/api/v1/events", json=payload)
    assert r1.status_code == 201, r1.text
    b1 = r1.json()
    assert b1["accepted"] == 1
    assert b1["deduplicated"] == 0

    r2 = client.post("/api/v1/events", json=payload)
    assert r2.status_code == 201, r2.text
    b2 = r2.json()
    assert b2["accepted"] == 0
    assert b2["deduplicated"] == 1

    analytics = client.get(f"/api/v1/experiments/{exp['id']}/analytics?mode=real", headers=auth_headers)
    assert analytics.status_code == 200
    assert analytics.json()["convertx_event_store"]["total_events"] == 1


def test_event_idempotency_batch(client: TestClient, auth_headers):
    exp = _setup_experiment(client, auth_headers)
    batch = {
        "events": [
            {
                "experiment_id": exp["id"],
                "visitor_key": "v1",
                "event_name": "page_view",
                "idempotency_key": "batch-1",
                "variant_key": "control",
            },
            {
                "experiment_id": exp["id"],
                "visitor_key": "v1",
                "event_name": "signup_completed",
                "idempotency_key": "batch-2",
                "variant_key": "control",
            },
            {
                "experiment_id": exp["id"],
                "visitor_key": "v1",
                "event_name": "page_view",
                "idempotency_key": "batch-1",  # duplicate in same batch retry scenario
                "variant_key": "control",
            },
        ]
    }
    r = client.post("/api/v1/events", json=batch)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["accepted"] == 2
    assert body["deduplicated"] == 1

    analytics = client.get(f"/api/v1/experiments/{exp['id']}/analytics?mode=real", headers=auth_headers)
    assert analytics.json()["convertx_event_store"]["total_events"] == 2


def test_simulation_deterministic_dedup(client: TestClient, auth_headers):
    exp = _setup_experiment(client, auth_headers)
    payload = {"seed": 123, "visitors": 10, "conversion_rate_control": 0.2, "conversion_rate_treatment": 0.3}
    r1 = client.post(f"/api/v1/experiments/{exp['id']}/simulate", headers=auth_headers, json=payload)
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["generated_events"] > 0

    r2 = client.post(f"/api/v1/experiments/{exp['id']}/simulate", headers=auth_headers, json=payload)
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["generated_events"] == 0
    assert d2["deduplicated"] > 0

    analytics = client.get(f"/api/v1/experiments/{exp['id']}/analytics?mode=simulated", headers=auth_headers)
    total = analytics.json()["convertx_event_store"]["total_events"]
    assert total == d1["generated_events"]
