"""End-to-end API contract test using the exact bodies produced by the web app."""

from fastapi.testclient import TestClient


def _auth(client: TestClient) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "contract@example.com",
            "password": "password123",
            "full_name": "Contract Tester",
            "workspace_name": "Contract Workspace",
        },
    )
    assert response.status_code == 201, response.text
    data = response.json()
    # Frontend AuthResponse expects nested user/workspace plus the access token.
    assert data["access_token"]
    assert data["user"]["email"] == "contract@example.com"
    assert data["workspace"]["name"] == "Contract Workspace"
    return {"Authorization": f"Bearer {data['access_token']}"}


def test_frontend_workflow_against_backend(client: TestClient):
    headers = _auth(client)

    # PagesPage / PageBuilderPage create payload (slug is intentionally empty in the builder).
    page_response = client.post(
        "/api/v1/pages",
        headers=headers,
        json={
            "name": "Signup page",
            "slug": "",
            "headline": "Control hero",
            "description": "Control description",
            "cta_text": "Start free",
            "image_url": "",
            "theme": {
                "accent_color": "#7c3aed",
                "background_color": "#0f172a",
                "text_color": "#e2e8f0",
                "layout": "split",
                "image_position": "right",
            },
        },
    )
    assert page_response.status_code == 201, page_response.text
    page = page_response.json()
    assert page["name"] == "Signup page"
    assert page["slug"] == "signup-page"
    assert page["theme"]["accent_color"] == "#7c3aed"
    assert page["variants"][0]["key"] == "control"
    assert page["versions"], "versioning must record the first control version"

    # PageBuilderPage versioned save payload.
    patched = client.patch(
        f"/api/v1/pages/{page['id']}",
        headers=headers,
        json={
            "name": "Signup page",
            "slug": page["slug"],
            "headline": "Control hero v2",
            "description": "Control description v2",
            "cta_text": "Start free today",
            "image_url": "",
            "theme": {
                "accent_color": "#06b6d4",
                "background_color": "#0f172a",
                "text_color": "#e2e8f0",
                "layout": "centered",
                "image_position": "left",
            },
        },
    )
    assert patched.status_code == 200, patched.text
    assert len(patched.json()["versions"]) == 2
    assert patched.json()["theme"]["layout"] == "centered"

    # PageBuilderPage add-variant payload.
    variant_response = client.post(
        f"/api/v1/pages/{page['id']}/variants",
        headers=headers,
        json={
            "key": "treatment",
            "headline": "Treatment hero",
            "description": "Treatment description",
            "cta_text": "Try ConvertX",
            "image_url": "",
        },
    )
    assert variant_response.status_code == 201, variant_response.text
    variant = variant_response.json()
    assert variant["key"] == "treatment"
    assert variant["description"] == "Treatment description"

    # AI panel payload.
    ai_response = client.post(
        "/api/v1/ai/generate",
        headers=headers,
        json={"prompt": "Improve signup hero", "page_id": page["id"], "kind": "headline"},
    )
    assert ai_response.status_code == 200, ai_response.text
    ai = ai_response.json()
    assert ai["suggestions"], "frontend expects AIGenerateResponse.suggestions"
    assert ai["provider"] in {"ollama", "mock"}

    # ExperimentsPage create payload; backend wraps in { experiment: ... }.
    create_experiment = client.post(
        "/api/v1/experiments",
        headers=headers,
        json={
            "name": "Hero voice test",
            "hypothesis": "Outcome-led copy converts better.",
            "page_id": page["id"],
            "metric_event": "signup_completed",
            "traffic_allocation": 50,
            "status": "draft",
            "control_variant": {"key": "control", "headline": "Control hero v2"},
            "treatment_variant": {"key": "treatment", "headline": "Treatment hero"},
        },
    )
    assert create_experiment.status_code == 201, create_experiment.text
    created = create_experiment.json()
    experiment = created["experiment"]
    assert created["mocked"] is True
    assert experiment["page_id"] == page["id"]
    assert experiment["metric_event"] == "signup_completed"
    assert experiment["traffic_allocation"] == 50
    assert experiment["control_variant"]["key"] == "control"
    assert experiment["treatment_variant"]["key"] == "treatment"
    assert experiment["slug"] == page["slug"]

    # Experiment manager start action.
    started = client.post(f"/api/v1/experiments/{experiment['id']}/start", headers=headers)
    assert started.status_code == 200, started.text
    assert started.json()["experiment"]["status"] == "running"
    assert started.json()["flagsmith"]["mocked"] is True

    # Public visitor config expects flat keys and variant render fields.
    public = client.get(f"/api/v1/public/experiments/{page['slug']}")
    assert public.status_code == 200, public.text
    config = public.json()
    assert config["experiment_id"] == experiment["id"]
    assert config["flag_name"] == experiment["flag_name"]
    assert config["metric_event"] == "signup_completed"
    assert {v["key"] for v in config["variants"]} == {"control", "treatment"}
    assert all("headline" in v and "cta_text" in v for v in config["variants"])
    assert config["theme"]["accent_color"] == "#06b6d4"
    assert config["theme"]["layout"] == "centered"
    assert "api_token" not in config and "secret" not in str(config).lower()

    # PublicLandingPage event payloads, including a duplicate idempotency key.
    for visitor_key, variant_key in (("visitor-a", "control"), ("visitor-b", "treatment")):
        for event_name in ("page_view", "signup_completed"):
            body = {
                "experiment_id": experiment["id"],
                "visitor_key": visitor_key,
                "event_name": event_name,
                "variant_key": variant_key,
                "idempotency_key": f"sv:{visitor_key}:{event_name}:{variant_key}",
                "metadata": {"source": "contract-test"},
            }
            response = client.post("/api/v1/events", json=body)
            assert response.status_code == 201, response.text
    duplicate = client.post(
        "/api/v1/events",
        json={
            "experiment_id": experiment["id"],
            "visitor_key": "visitor-a",
            "event_name": "page_view",
            "variant_key": "control",
            "idempotency_key": "sv:visitor-a:page_view:control",
        },
    )
    assert duplicate.status_code == 201, duplicate.text
    assert duplicate.json()["deduplicated"] == 1

    # AnalyticsPage real-mode response shape.
    real_analytics = client.get(
        f"/api/v1/experiments/{experiment['id']}/analytics?mode=real", headers=headers
    )
    assert real_analytics.status_code == 200, real_analytics.text
    real = real_analytics.json()
    assert real["simulated"] is False
    assert real["merged"] is False
    assert len(real["convertx"]["variants"]) == 2
    assert {v["key"] for v in real["convertx"]["variants"]} == {"control", "treatment"}
    assert all(v["visitors"] == 1 and v["conversions"] == 1 for v in real["convertx"]["variants"])
    assert real["flagsmith"]["available"] is False  # mock mode never claims real Bayesian results

    # AnalyticsPage simulation response shapes and strict data separation.
    simulation = client.post(
        f"/api/v1/experiments/{experiment['id']}/simulate",
        headers=headers,
        json={"seed": 42, "visitors": 10},
    )
    assert simulation.status_code == 200, simulation.text
    assert simulation.json()["is_simulated"] is True
    simulated_analytics = client.get(
        f"/api/v1/experiments/{experiment['id']}/analytics?mode=simulated", headers=headers
    )
    assert simulated_analytics.status_code == 200, simulated_analytics.text
    simulated = simulated_analytics.json()
    assert simulated["simulated"] is True
    assert simulated["convertx_event_store"]["mode"] == "simulated"
    assert simulated["convertx_event_store"]["total_events"] > 0
    assert real["convertx_event_store"]["total_events"] == 4
    assert real["convertx_event_store"]["total_events"] != simulated["convertx_event_store"]["total_events"]

    # WinnerConfirmation rollout payload; backend resolves the key to the same flag's mv-option.
    rollout = client.post(
        f"/api/v1/experiments/{experiment['id']}/rollout",
        headers=headers,
        json={"winner_variant_id": "treatment", "confirmed": True},
    )
    assert rollout.status_code == 200, rollout.text
    rolled = rollout.json()
    assert rolled["experiment"]["status"] == "completed"
    assert rolled["experiment"]["winner_variant_id"] == "treatment"
    assert rolled["flagsmith"]["complete"]["mocked"] is True
