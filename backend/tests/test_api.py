from fastapi.testclient import TestClient


def test_health(client: TestClient):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_workspace_get_and_patch(client: TestClient, auth_headers):
    r = client.get("/api/v1/workspaces/current", headers=auth_headers)
    assert r.status_code == 200
    ws = r.json()
    assert ws["name"]

    p = client.patch("/api/v1/workspaces/current", headers=auth_headers, json={"name": "Updated Workspace"})
    assert p.status_code == 200
    assert p.json()["name"] == "Updated Workspace"


def test_landing_page_crud(client: TestClient, auth_headers):
    create = client.post(
        "/api/v1/landing-pages",
        headers=auth_headers,
        json={"slug": "home-page", "title": "Home", "description": "desc", "status": "draft"},
    )
    assert create.status_code == 201, create.text
    page = create.json()

    lst = client.get("/api/v1/landing-pages", headers=auth_headers)
    assert lst.status_code == 200
    assert any(p["id"] == page["id"] for p in lst.json())

    got = client.get(f"/api/v1/landing-pages/{page['id']}", headers=auth_headers)
    assert got.status_code == 200

    upd = client.patch(f"/api/v1/landing-pages/{page['id']}", headers=auth_headers, json={"title": "Home v2"})
    assert upd.status_code == 200
    assert upd.json()["title"] == "Home v2"

    delete = client.delete(f"/api/v1/landing-pages/{page['id']}", headers=auth_headers)
    assert delete.status_code == 204


def test_page_variant_versioning(client: TestClient, auth_headers):
    page = client.post(
        "/api/v1/landing-pages",
        headers=auth_headers,
        json={"slug": "versioned", "title": "Versioned", "status": "draft"},
    ).json()

    v1 = client.post(
        f"/api/v1/landing-pages/{page['id']}/variants",
        headers=auth_headers,
        json={"variant_key": "control", "name": "Control", "headline": "H1", "cta_text": "Buy"},
    )
    assert v1.status_code == 201, v1.text
    v1_data = v1.json()
    assert v1_data["version"] == 1
    assert v1_data["is_current"] is True

    v2 = client.patch(
        f"/api/v1/landing-pages/{page['id']}/variants/{v1_data['id']}",
        headers=auth_headers,
        json={"headline": "H2"},
    )
    assert v2.status_code == 200, v2.text
    v2_data = v2.json()
    assert v2_data["version"] == 2
    assert v2_data["is_current"] is True
    assert v2_data["headline"] == "H2"

    lst = client.get(f"/api/v1/landing-pages/{page['id']}/variants?current_only=true", headers=auth_headers)
    assert lst.status_code == 200
    current = lst.json()
    assert len(current) == 1
    assert current[0]["version"] == 2

    all_versions = client.get(f"/api/v1/landing-pages/{page['id']}/variants?current_only=false", headers=auth_headers)
    assert len(all_versions.json()) == 2


def _create_page_and_experiment(client: TestClient, auth_headers):
    page = client.post(
        "/api/v1/landing-pages",
        headers=auth_headers,
        json={"slug": "exp-page", "title": "Exp Page", "status": "published"},
    ).json()
    for key, name in [("control", "Control"), ("treatment", "Treatment")]:
        client.post(
            f"/api/v1/landing-pages/{page['id']}/variants",
            headers=auth_headers,
            json={"variant_key": key, "name": name, "headline": f"{name} headline", "cta_text": "Sign up"},
        )
    exp_resp = client.post(
        "/api/v1/experiments",
        headers=auth_headers,
        json={
            "landing_page_id": page["id"],
            "name": "Hero Test",
            "hypothesis": "Treatment improves signups",
            "metric_event_name": "signup_completed",
            "variant_keys": ["control", "treatment"],
        },
    )
    return page, exp_resp


def test_experiment_create_start_and_mock_labels(client: TestClient, auth_headers):
    _, exp_resp = _create_page_and_experiment(client, auth_headers)
    assert exp_resp.status_code == 201, exp_resp.text
    data = exp_resp.json()
    assert data["mocked"] is True
    assert data["mode"] == "mock"
    assert "MOCKED" in data["message"]
    exp = data["experiment"]
    assert exp["flag_name"]
    assert exp["flagsmith_feature_id"] is not None

    start = client.post(f"/api/v1/experiments/{exp['id']}/start", headers=auth_headers)
    assert start.status_code == 200, start.text
    start_data = start.json()
    assert start_data["mocked"] is True
    assert start_data["experiment"]["status"] == "running"


def test_public_experiment_config_no_secrets(client: TestClient, auth_headers):
    page, exp_resp = _create_page_and_experiment(client, auth_headers)
    assert exp_resp.status_code == 201
    pub = client.get(f"/api/v1/public/experiments/{page['slug']}")
    assert pub.status_code == 200, pub.text
    body = pub.json()
    assert body["flag_name"]
    assert body["metric_event"] == "signup_completed"
    assert len(body["variants"]) >= 2
    # no secrets
    dumped = str(body).lower()
    assert "api_token" not in dumped
    assert "jwt_secret" not in dumped


def test_ai_generate_mock(client: TestClient, auth_headers):
    r = client.post(
        "/api/v1/ai/generate",
        headers=auth_headers,
        json={"prompt": "SaaS landing page for analytics", "tone": "confident", "goal": "signups", "num_variants": 2},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["provider"] == "mock"
    assert data["mocked"] is True
    assert len(data["variants"]) == 2


def test_landing_page_theme_rejects_invalid_color(client: TestClient, auth_headers):
    r = client.post(
        "/api/v1/pages",
        headers=auth_headers,
        json={
            "name": "Theme validation",
            "slug": "theme-validation",
            "theme": {"accent_color": "red"},
        },
    )
    assert r.status_code == 422, r.text


def test_simulation_and_analytics_separation(client: TestClient, auth_headers):
    _, exp_resp = _create_page_and_experiment(client, auth_headers)
    exp_id = exp_resp.json()["experiment"]["id"]
    start = client.post(f"/api/v1/experiments/{exp_id}/start", headers=auth_headers)
    assert start.status_code == 200, start.text

    sim = client.post(
        f"/api/v1/experiments/{exp_id}/simulate",
        headers=auth_headers,
        json={"seed": 42, "visitors": 20, "conversion_rate_control": 0.1, "conversion_rate_treatment": 0.5},
    )
    assert sim.status_code == 200, sim.text
    sim_data = sim.json()
    assert sim_data["is_simulated"] is True
    assert sim_data["generated_events"] > 0

    # simulated analytics
    sim_analytics = client.get(f"/api/v1/experiments/{exp_id}/analytics?mode=simulated", headers=auth_headers)
    assert sim_analytics.status_code == 200, sim_analytics.text
    sbody = sim_analytics.json()
    assert sbody["mode"] == "simulated"
    assert sbody["merged"] is False
    assert sbody["convertx_event_store"]["label"] == "ConvertX event store (not Flagsmith results)"
    assert sbody["convertx_event_store"]["mode"] == "simulated"
    assert sbody["convertx_event_store"]["total_events"] > 0

    # real analytics must not merge simulated
    real_analytics = client.get(f"/api/v1/experiments/{exp_id}/analytics?mode=real", headers=auth_headers)
    assert real_analytics.status_code == 200
    rbody = real_analytics.json()
    assert rbody["mode"] == "real"
    assert rbody["convertx_event_store"]["mode"] == "real"
    assert rbody["convertx_event_store"]["total_events"] == 0
    assert "not Flagsmith" in rbody["convertx_event_store"]["note"]
    assert "Bayesian" in rbody["flagsmith_results"]["note"] or "MOCKED" in rbody["flagsmith_results"]["note"]
