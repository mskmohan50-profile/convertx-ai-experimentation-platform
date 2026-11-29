import os

import pytest

from app.services.flagsmith import get_flagsmith_service, reset_mock_flagsmith_service


def test_flagsmith_mock_service_runs():
    """Mocked Flagsmith tests run otherwise (always run in mock mode)."""
    os.environ["FLAGSMITH_MODE"] = "mock"
    reset_mock_flagsmith_service()
    # reload settings-driven behavior by constructing directly through factory with env
    from app.core.config import settings

    old = settings.flagsmith_mode
    settings.flagsmith_mode = "mock"
    try:
        svc = get_flagsmith_service()
        assert svc.mode == "mock"
        assert svc.mocked is True
        projects = svc.list_projects()
        assert isinstance(projects, list)
        print("FLAGSmitH TEST: mock service test RAN")
    finally:
        settings.flagsmith_mode = old
        reset_mock_flagsmith_service()


real_creds_present = all(
    os.getenv(k)
    for k in ["FLAGSMITH_API_TOKEN", "FLAGSMITH_PROJECT_ID", "FLAGSMITH_ENVIRONMENT_KEY"]
) and os.getenv("FLAGSMITH_MODE", "").lower() == "real"


@pytest.mark.skipif(not real_creds_present, reason="Skipped unless FLAGSMITH_MODE=real and credentials are present")
def test_flagsmith_real_integration_list_projects():
    """Runs only when FLAGSMITH_MODE=real and credentials are present."""
    from app.core.config import settings

    # settings already loaded from env; ensure mode real
    settings.flagsmith_mode = "real"
    reset_mock_flagsmith_service()
    svc = get_flagsmith_service()
    assert svc.mode == "real"
    assert svc.mocked is False
    projects = svc.list_projects()  # documented GET /api/v1/projects/
    assert isinstance(projects, list)
    print(f"FLAGSmitH TEST: real integration RAN; projects={len(projects)}")
