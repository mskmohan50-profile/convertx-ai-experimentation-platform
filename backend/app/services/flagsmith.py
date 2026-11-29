"""Flagsmith Management API integration.

Only documented endpoints/methods from docs/FLAGSMITH_NOTES.md are used.
Base: https://api.flagsmith.com
Auth: Authorization: Api-Key <token>
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.config import settings


class FlagsmithServiceError(Exception):
    def __init__(self, status_code: int, detail: str, payload: Any = None):
        self.status_code = status_code
        self.detail = detail
        self.payload = payload
        super().__init__(detail)


@dataclass
class FlagsmithContext:
    mode: str
    mocked: bool
    base_url: str
    project_id: int
    environment_key: str
    environment_id: int
    dashboard_url: str


class BaseFlagsmithService:
    mode: str = "mock"
    mocked: bool = True

    def context(self) -> FlagsmithContext:
        return FlagsmithContext(
            mode=self.mode,
            mocked=self.mocked,
            base_url=settings.flagsmith_base_url,
            project_id=settings.flagsmith_project_id,
            environment_key=settings.flagsmith_environment_key,
            environment_id=settings.flagsmith_environment_id,
            dashboard_url=settings.flagsmith_dashboard_url,
        )

    # --- project/environment discovery ---
    def list_projects(self) -> list[dict[str, Any]]:
        raise NotImplementedError

    def get_project_environments(self, project_pk: int) -> list[dict[str, Any]]:
        raise NotImplementedError

    def get_warehouse_connections(self, environment_api_key: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    # --- features / mv options ---
    def list_features(self, project_pk: int, **params: Any) -> list[dict[str, Any]]:
        raise NotImplementedError

    def create_feature(self, project_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    def create_mv_option(self, project_pk: int, feature_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    def list_mv_options(self, project_pk: int, feature_pk: int) -> list[dict[str, Any]]:
        raise NotImplementedError

    # --- metrics ---
    def list_experiment_metrics(self, environment_api_key: str, q: str | None = None) -> list[dict[str, Any]]:
        raise NotImplementedError

    def create_experiment_metric(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    # --- experiments ---
    def create_experiment(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    def list_experiments(self, environment_api_key: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    def start_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        raise NotImplementedError

    def pause_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        raise NotImplementedError

    def patch_rollout(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    def refresh_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        raise NotImplementedError

    def get_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        raise NotImplementedError

    def get_exposures(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        raise NotImplementedError

    def complete_experiment(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError


def _normalize_list(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("results", "data", "items"):
            if key in data and isinstance(data[key], list):
                return data[key]
    return []


class RealFlagsmithService(BaseFlagsmithService):
    mode = "real"
    mocked = False

    def __init__(self) -> None:
        token = settings.flagsmith_api_token
        if not token:
            raise FlagsmithServiceError(503, "FLAGSMITH_API_TOKEN is required in FLAGSMITH_MODE=real")
        self.base_url = settings.flagsmith_base_url.rstrip("/")
        self.headers = {
            "Authorization": f"Api-Key {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    def _request(self, method: str, path: str, *, params: dict[str, Any] | None = None, json: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}{path}"
        try:
            with httpx.Client(timeout=30.0) as client:
                resp = client.request(method, url, headers=self.headers, params=params, json=json)
        except httpx.HTTPError as exc:
            raise FlagsmithServiceError(502, f"Flagsmith request failed: {exc}") from exc

        if resp.status_code == 429:
            raise FlagsmithServiceError(429, "Flagsmith rate limit exceeded", _safe_json(resp))
        if resp.status_code >= 400:
            raise FlagsmithServiceError(resp.status_code, f"Flagsmith API error: {resp.status_code}", _safe_json(resp))
        if resp.status_code == 204 or not resp.content:
            return {}
        return _safe_json(resp)

    # documented: GET /api/v1/projects/
    def list_projects(self) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", "/api/v1/projects/"))

    # documented: GET /api/v1/projects/{project_pk}/environments/
    def get_project_environments(self, project_pk: int) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", f"/api/v1/projects/{project_pk}/environments/"))

    # documented: GET /api/v1/environments/{environment_api_key}/warehouse-connections/
    def get_warehouse_connections(self, environment_api_key: str) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", f"/api/v1/environments/{environment_api_key}/warehouse-connections/"))

    # documented: GET /api/v1/projects/{project_pk}/features/
    def list_features(self, project_pk: int, **params: Any) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", f"/api/v1/projects/{project_pk}/features/", params=params or None))

    # documented: POST /api/v1/projects/{project_pk}/features/
    def create_feature(self, project_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/projects/{project_pk}/features/", json=payload)

    # documented: POST /api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/
    def create_mv_option(self, project_pk: int, feature_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/", json=payload)

    # documented: GET /api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/
    def list_mv_options(self, project_pk: int, feature_pk: int) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", f"/api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/"))

    # documented: GET /api/v1/environments/{environment_api_key}/experiment-metrics/
    def list_experiment_metrics(self, environment_api_key: str, q: str | None = None) -> list[dict[str, Any]]:
        params = {"q": q} if q else None
        return _normalize_list(self._request("GET", f"/api/v1/environments/{environment_api_key}/experiment-metrics/", params=params))

    # documented: POST /api/v1/environments/{environment_api_key}/experiment-metrics/
    def create_experiment_metric(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiment-metrics/", json=payload)

    # documented: POST /api/v1/environments/{environment_api_key}/experiments/
    def create_experiment(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiments/", json=payload)

    # documented in API explorer: GET .../experiments/
    def list_experiments(self, environment_api_key: str) -> list[dict[str, Any]]:
        return _normalize_list(self._request("GET", f"/api/v1/environments/{environment_api_key}/experiments/"))

    # documented: POST .../experiments/{experiment_id}/start/
    def start_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/start/")

    # documented: POST .../experiments/{experiment_id}/pause/
    def pause_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/pause/")

    # documented: PATCH .../experiments/{experiment_id}/rollout/
    def patch_rollout(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("PATCH", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/rollout/", json=payload)

    # documented: POST .../experiments/{experiment_id}/results/refresh/
    def refresh_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/results/refresh/")

    # documented: GET .../experiments/{experiment_id}/results/
    def get_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        data = self._request("GET", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/results/")
        return data if isinstance(data, dict) else {"data": data}

    # documented: GET .../experiments/{experiment_id}/exposures/
    def get_exposures(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        data = self._request("GET", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/exposures/")
        return data if isinstance(data, dict) else {"data": data}

    # documented: POST .../experiments/{experiment_id}/complete/
    def complete_experiment(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", f"/api/v1/environments/{environment_api_key}/experiments/{experiment_id}/complete/", json=payload)


def _safe_json(resp: httpx.Response) -> Any:
    try:
        return resp.json()
    except Exception:
        return {"raw": resp.text}


class MockFlagsmithService(BaseFlagsmithService):
    """In-memory deterministic mock. Clearly labeled MOCKED in API responses."""
    mode = "mock"
    mocked = True

    def __init__(self) -> None:
        self._feature_seq = 1000
        self._mv_seq = 2000
        self._metric_seq = 3000
        self._exp_seq = 4000
        self.features: dict[int, dict[str, Any]] = {}
        self.mv_options: dict[int, list[dict[str, Any]]] = {}
        self.metrics: dict[int, dict[str, Any]] = {}
        self.experiments: dict[int, dict[str, Any]] = {}

    def list_projects(self) -> list[dict[str, Any]]:
        return [{"id": settings.flagsmith_project_id or 1, "name": "Mock Project"}]

    def get_project_environments(self, project_pk: int) -> list[dict[str, Any]]:
        return [{"id": settings.flagsmith_environment_id or 1, "name": "Mock Environment", "api_key": settings.flagsmith_environment_key or "mock_env_key"}]

    def get_warehouse_connections(self, environment_api_key: str) -> list[dict[str, Any]]:
        return [{"status": "MOCKED", "message": "Mock warehouse connection; real Flagsmith requires dashboard warehouse setup."}]

    def list_features(self, project_pk: int, **params: Any) -> list[dict[str, Any]]:
        items = list(self.features.values())
        search = params.get("search")
        if search:
            items = [f for f in items if search.lower() in f["name"].lower()]
        ftype = params.get("type")
        if ftype:
            items = [f for f in items if f.get("type") == ftype]
        return items

    def create_feature(self, project_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        self._feature_seq += 1
        fid = self._feature_seq
        feature = {"id": fid, "project": project_pk, **payload}
        self.features[fid] = feature
        self.mv_options.setdefault(fid, [])
        return feature

    def create_mv_option(self, project_pk: int, feature_pk: int, payload: dict[str, Any]) -> dict[str, Any]:
        self._mv_seq += 1
        opt = {"id": self._mv_seq, **payload}
        self.mv_options.setdefault(feature_pk, []).append(opt)
        return opt

    def list_mv_options(self, project_pk: int, feature_pk: int) -> list[dict[str, Any]]:
        return list(self.mv_options.get(feature_pk, []))

    def list_experiment_metrics(self, environment_api_key: str, q: str | None = None) -> list[dict[str, Any]]:
        items = list(self.metrics.values())
        if q:
            items = [m for m in items if q.lower() in m.get("name", "").lower()]
        return items

    def create_experiment_metric(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        self._metric_seq += 1
        mid = self._metric_seq
        metric = {"id": mid, **payload}
        self.metrics[mid] = metric
        return metric

    def create_experiment(self, environment_api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        self._exp_seq += 1
        eid = self._exp_seq
        exp = {"id": eid, "status": "draft", **payload}
        self.experiments[eid] = exp
        return exp

    def list_experiments(self, environment_api_key: str) -> list[dict[str, Any]]:
        return list(self.experiments.values())

    def start_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        exp = self.experiments.get(experiment_id, {"id": experiment_id})
        exp["status"] = "running"
        self.experiments[experiment_id] = exp
        return {"id": experiment_id, "status": "running", "mocked": True}

    def pause_experiment(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        exp = self.experiments.get(experiment_id, {"id": experiment_id})
        exp["status"] = "paused"
        self.experiments[experiment_id] = exp
        return {"id": experiment_id, "status": "paused", "mocked": True}

    def patch_rollout(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        exp = self.experiments.get(experiment_id, {"id": experiment_id})
        exp["rollout"] = payload
        self.experiments[experiment_id] = exp
        return {"id": experiment_id, "rollout": payload, "mocked": True}

    def refresh_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any]:
        return {"id": experiment_id, "refreshed": True, "mocked": True}

    def get_results(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        # Mocked - no real Bayesian computation; clearly labeled.
        return {
            "mocked": True,
            "status": "mocked",
            "detail": "MOCKED: No real Flagsmith Bayesian results are computed locally. In real mode, results come from GET .../results/.",
            "statistics": None,
            "variants": [],
        }

    def get_exposures(self, environment_api_key: str, experiment_id: int) -> dict[str, Any] | None:
        return {"mocked": True, "exposures": None}

    def complete_experiment(self, environment_api_key: str, experiment_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        exp = self.experiments.get(experiment_id, {"id": experiment_id})
        exp["status"] = "completed"
        exp["completion"] = payload
        self.experiments[experiment_id] = exp
        return {"id": experiment_id, "status": "completed", "payload": payload, "mocked": True}


_mock_service: MockFlagsmithService | None = None


def get_flagsmith_service() -> BaseFlagsmithService:
    if settings.flagsmith_mode.lower() == "real":
        return RealFlagsmithService()
    global _mock_service
    if _mock_service is None:
        _mock_service = MockFlagsmithService()
    return _mock_service


def reset_mock_flagsmith_service() -> None:
    global _mock_service
    _mock_service = None
