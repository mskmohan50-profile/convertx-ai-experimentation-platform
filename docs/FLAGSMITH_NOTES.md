# Flagsmith research gate — ConvertX

Research date: 2026-11-29. Scope: docs.flagsmith.com current docs, the official API Explorer/OpenAPI specification linked from the docs, and flagsmith.com/pricing.

**Research gate: COMPLETE. Implementation gate: CLEARED for mock/local builds; real mode remains owner-blocked.** The owner selected a paid/trial Cloud project and backend `.env` for secrets; real AI generation uses open-source Ollama. Native Flagsmith Experimentation still requires credentials and a connected warehouse that only the project owner can supply. Code uses only the documented items below; real integration has not been claimed or verified. See “Blockers” at the end.

No endpoints or SDK methods below were invented. Every item has a primary docs URL. The Management API docs explicitly point to the API Explorer and OpenAPI spec as the canonical endpoint reference: https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/ (API Explorer: https://api.flagsmith.com/api/v1/docs/, OpenAPI JSON: https://api.flagsmith.com/api/v1/swagger.json).

---

## 1. Capability and plan findings

| Capability | Finding | Source |
| --- | --- | --- |
| Multivariate flags | Supported. Require identified users; bucketing is deterministic per identity/environment; percentages sum to 100; same identity gets same variant. Variant keys are required for Experimentation exposures. | https://docs.flagsmith.com/managing-flags/core-management ; https://docs.flagsmith.com/experimentation/run-an-experiment#troubleshooting |
| Native Experimentation (A/B + MVT) | Beta. Requires connected warehouse, metric, multivariate flag, then experiment. Flag/config locked while running; one active experiment per flag. | https://docs.flagsmith.com/experimentation/ ; https://docs.flagsmith.com/experimentation/create-an-experiment |
| Warehouse | Mandatory before experiments. Managed Flagsmith warehouse is Cloud-only. BYO ClickHouse/Databricks/PostgreSQL requires Scale-Up or Enterprise on Cloud. | https://docs.flagsmith.com/experimentation/connect-a-warehouse/ ; https://docs.flagsmith.com/experimentation/connect-postgresql |
| Event collection | JavaScript/React SDK `@flagsmith/flagsmith` **12.4.0+**. Uses `enableEvents: true`, identified identities, `getExperimentFlag`, `trackExposureEvent`, `trackEvent`, `flushEvents`. Events buffered ~10s. | https://docs.flagsmith.com/experimentation/run-an-experiment |
| Bayesian results | Dashboard shows win probability, lift, credible intervals. The official OpenAPI also documents `GET .../experiments/{experiment_id}/results/` with `statistics.chance_to_win`, `statistics.winner`, `statistics.lift`, and per-variant `evaluations`/`conversions`/`conversion_rate`. The official agent prompt explicitly says to refresh and read `GET .../results/`. We will consume only this API response; if fields are absent/null we hide them and link to the dashboard. We will never compute or relabel local numbers as Flagsmith results. | https://docs.flagsmith.com/experimentation/analyse-an-experiment ; https://docs.flagsmith.com/experimentation/statistics ; https://api.flagsmith.com/api/v1/swagger.json ; https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent |
| Pricing | Free: 50k requests/mo, 1 project, unlimited flags, API access. **A/B and MVT Testing and 3rd Party Integrations are listed as Start-Up+ additions; free comparison table leaves them unchecked/blank.** Native Experimentation needs a paid/ trial-enabled project. | https://flagsmith.com/pricing ; https://docs.flagsmith.com/experimentation/connect-a-warehouse/ |
| Legacy/DIY A/B | Multivariate flags + own analytics remain supported without native Experimentation, but that is explicitly a different approach and cannot be presented as Flagsmith Experimentation results. | https://docs.flagsmith.com/experimentation-ab-testing |

---

## 2. Authentication and configuration we will use

| Item | Value/config | Docs URL |
| --- | --- | --- |
| Management API base (Cloud) | `https://api.flagsmith.com/` | https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication |
| Management API auth header | `Authorization: Api-Key <ORG_API_TOKEN>` — secret, backend only. Granular RBAC tokens require Scale-Up/Enterprise; an org admin token is sufficient for the demo. | https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication ; https://flagsmith.com/pricing |
| Flags API base (Cloud) | Client SDK default: `https://edge.api.flagsmith.com/api/v1/` | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#initialisation-options |
| Flags API auth header | `X-Environment-Key: <CLIENT_SIDE_ENVIRONMENT_KEY>` — public by design; frontend only receives this. | https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/flags-api/authentication |
| Environment/project identity | Backend env vars: `FLAGSMITH_PROJECT_ID`, `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_ENVIRONMENT_ID`, `FLAGSMITH_DASHBOARD_URL`. Frontend env: `VITE_FLAGSMITH_ENVIRONMENT_KEY` only. | https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/flags-api/authentication ; https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication |
| Rate limits | Management API default limit is **500 requests/minute**; SDK requests are not second-rate-limited but plan limits apply. App will handle 429 with retry/backoff and a UI rate-limit state. | https://docs.flagsmith.com/administration-and-security/governance-and-compliance/system-limits#management-api-rate-limit ; https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/ |

---

## 3. Management API endpoints we will call (server-side only)

All paths below are relative to `https://api.flagsmith.com` on Cloud. The canonical machine-readable reference is https://api.flagsmith.com/api/v1/swagger.json; human explorer: https://api.flagsmith.com/api/v1/docs/. The docs page that links them is https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/.

| Purpose | Endpoint | Planned body/query | Docs URL |
| --- | --- | --- | --- |
| Resolve configured project | `GET /api/v1/projects/` | None; returns projects visible to token. | https://api.flagsmith.com/api/v1/docs/#/Projects |
| Resolve environment IDs | `GET /api/v1/projects/{project_pk}/environments/` | `project_pk` = configured project ID. | https://api.flagsmith.com/api/v1/docs/#/Projects |
| Verify warehouse before experiment creation | `GET /api/v1/environments/{environment_api_key}/warehouse-connections/` | None. If empty, stop and direct owner to dashboard setup. | https://api.flagsmith.com/api/v1/docs/#/Environments ; setup UI: https://docs.flagsmith.com/experimentation/connect-a-warehouse/ |
| Find existing ConvertX multivariate flag | `GET /api/v1/projects/{project_pk}/features/` | `environment=<environment_id>`, `search=<flag_name>`, `type=MULTIVARIATE` | https://api.flagsmith.com/api/v1/docs/#/Features |
| Create multivariate flag | `POST /api/v1/projects/{project_pk}/features/` | `{ "name": "convertx_<page>_<experiment>", "type": "MULTIVARIATE", "default_enabled": true, "initial_value": "control", "description": "..." }` | https://api.flagsmith.com/api/v1/docs/#/Features |
| Add keyed treatment variants | `POST /api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/` | `{ "feature": <feature_id>, "type": "unicode", "string_value": "<variant-key>", "default_percentage_allocation": 0, "key": "<variant-key>" }`. Key is required; without it exposures are not attributed. | https://api.flagsmith.com/api/v1/docs/#/Features ; requirement: https://docs.flagsmith.com/experimentation/run-an-experiment#troubleshooting ; CLI equivalent: https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent |
| Read created variants/IDs | `GET /api/v1/projects/{project_pk}/features/{feature_pk}/mv-options/` | None; returns `id` values needed by experiment rollout. | https://api.flagsmith.com/api/v1/docs/#/Features |
| Find existing metric | `GET /api/v1/environments/{environment_api_key}/experiment-metrics/` | Optional `q` search by name. | https://api.flagsmith.com/api/v1/docs/#/Environments ; workflow: https://docs.flagsmith.com/experimentation/create-metrics |
| Create conversion metric | `POST /api/v1/environments/{environment_api_key}/experiment-metrics/` | `{ "name": "Signup Completion", "aggregation": "occurrence", "direction": "up", "definition": { "version": 1, "event": "signup_completed" } }` | https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent ; https://docs.flagsmith.com/experimentation/create-metrics |
| Create experiment | `POST /api/v1/environments/{environment_api_key}/experiments/` | `{ "feature": <flag_id>, "name": "...", "hypothesis": "...", "metrics": [{"metric": <metric_id>, "expected_direction": "increase"}], "experiment_rollout": {"enabled": false, "rollout_percentage": 100, "feature_state_value": {"type":"string","value":"control"}, "multivariate_feature_state_values": [{"multivariate_feature_option": <variant_id>, "percentage_allocation": 50}]} }` | https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent ; https://docs.flagsmith.com/experimentation/create-an-experiment |
| Change rollout/split | `PATCH /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/rollout/` | `{ "enabled": true|false, "rollout_percentage": <0-100>, "multivariate_feature_state_values": [...] }` | https://api.flagsmith.com/api/v1/docs/#/Environments ; UI behavior: https://docs.flagsmith.com/experimentation/create-an-experiment#2-rollout-configuration |
| Start experiment | `POST /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/start/` | None. Locks flag and enables rollout. | https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent |
| Pause experiment | `POST /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/pause/` | None. | https://api.flagsmith.com/api/v1/docs/#/Environments |
| Refresh computed results | `POST /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/results/refresh/` | At most once per 5 minutes. | https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent ; https://docs.flagsmith.com/experimentation/analyse-an-experiment#results |
| Read Flagsmith results | `GET /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/results/` | Returns variant evaluations/conversions/conversion_rate and `statistics.chance_to_win`, `statistics.winner`, `statistics.lift`, `statistics.recommendation`. Render only when fields are present; otherwise dashboard link. | https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent ; https://api.flagsmith.com/api/v1/swagger.json ; dashboard explanation: https://docs.flagsmith.com/experimentation/analyse-an-experiment |
| Read Flagsmith exposures | `GET /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/exposures/` | Returns computed per-variant exposure counts, or null before computation. | https://api.flagsmith.com/api/v1/docs/#/Environments ; UI: https://docs.flagsmith.com/experimentation/statistics#exposures |
| Finish experiment and roll out winner | `POST /api/v1/environments/{environment_api_key}/experiments/{experiment_id}/complete/` | `{ "rollout_decision": "variant", "rollout_variant": <mv_option_id> }`. Also supports `"control"` or `"disable"`. This is the documented way to end an experiment and make a variation the flag default. | https://api.flagsmith.com/api/v1/docs/#/Environments ; UI behavior: https://docs.flagsmith.com/experimentation/analyse-an-experiment#ending-the-experiment |

**Not used / not invented:** there is no documented Management API endpoint for enabling the managed Flagsmith warehouse; that is a dashboard action documented at https://docs.flagsmith.com/experimentation/connect-a-warehouse/. ConvertX will verify via `GET .../warehouse-connections/` and will not try to invent an enable endpoint. We also will not call the generic `POST /api/v1/events/` for experimentation events; the documented path is the SDK event processor (`enableEvents` + `trackEvent` + `flushEvents`).

---

## 4. Client SDK methods and config we will use

Sources: https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript , https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/react , https://docs.flagsmith.com/experimentation/run-an-experiment , https://docs.flagsmith.com/experimentation/example-paypal-button .

| SDK method/config | Use | Docs URL |
| --- | --- | --- |
| `npm i @flagsmith/flagsmith@^12.4.0` | Browser/React package with experimentation support. | https://docs.flagsmith.com/experimentation/run-an-experiment |
| `flagsmith.init({ environmentID, identity, traits, enableEvents: true, onChange, onError, api?, eventProcessorConfig? })` | Initialise public client key, identify anonymous GUID, enable event batching. `environmentID` is the client-side key only. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#initialisation-options ; https://docs.flagsmith.com/experimentation/run-an-experiment#initialise |
| `flagsmith.identify(userId, traits?)` | Identify persistent anonymous visitor GUID (recommended unguessable GUID). | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#identifying-users ; https://docs.flagsmith.com/flagsmith-concepts/identities |
| `flagsmith.setTrait(key, value)` / `setTraits(values)` | Optional visitor traits such as `experiment_id`, `landing_page_id`. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#available-functions |
| `flagsmith.getExperimentFlag(flagKey)` | Evaluate the experiment flag **and record exposure** at point of display. | https://docs.flagsmith.com/experimentation/run-an-experiment#record-exposures |
| `flagsmith.trackExposureEvent(flagKey, { value: flag.variant })` | Only when manually recording exposure after normal evaluation. | https://docs.flagsmith.com/experimentation/run-an-experiment#record-exposures |
| `flagsmith.trackEvent(eventName, { value?, traits?, metadata? })` | Send `page_view`, `cta_clicked`, `signup_started`, `signup_completed`, `pricing_clicked` to Flagsmith. Names must exactly match configured metric event names. | https://docs.flagsmith.com/experimentation/run-an-experiment#track-conversions ; https://docs.flagsmith.com/experimentation/create-metrics |
| `await flagsmith.flushEvents()` | Send buffered events before page unload / test script exit. | https://docs.flagsmith.com/experimentation/run-an-experiment#initialise |
| `flagsmith.getValue(key, { json?, fallback? })` / `getAllFlags()` | Non-exposure flag reads / diagnostics. Never labelled as experiment results. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#available-functions |
| `createFlagsmithInstance()` | Isolated SDK instance for E2E tests with two visitor IDs. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/javascript#multiple-sdk-instances |
| `<FlagsmithProvider flagsmith={flagsmith} options={{...}}>` | React context provider. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/react#step-1-wrapping-your-application-with-flagsmith-provider |
| `useExperiment('flag_key')` | React hook that evaluates flag and records exposure. | https://docs.flagsmith.com/experimentation/example-paypal-button#4-instrument-the-checkout |
| `useFlags`, `useFlagsmith`, `useFlagsmithLoading` | React hooks for flag values, instance access, loading state. | https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/react#useflags-api-reference ; https://docs.flagsmith.com/integrating-with-flagsmith/sdks/client-side-sdks/react#useflagsmithloading-api-reference |

### Visitor tracking contract

- Identity: persistent anonymous GUID stored in `localStorage`/cookie, never an incrementing integer (docs recommend unguessable GUIDs): https://docs.flagsmith.com/flagsmith-concepts/identities and https://docs.flagsmith.com/experimentation-ab-testing#handling-anonymousunknown-identities.
- Exposure: `getExperimentFlag(flagKey)` or `useExperiment(flagKey)` at the moment the visitor sees the variant.
- Conversion events: `signup_completed` is the primary occurrence metric; other events are stored in Postgres and optionally tracked to Flagsmith for diagnostics. Case-sensitive exact names: https://docs.flagsmith.com/experimentation/run-an-experiment#track-conversions.
- Idempotency: Postgres will enforce `(experiment_id, visitor_id, event_name, idempotency_key)` uniqueness. Flagsmith exposure dedupe is documented per identity: https://docs.flagsmith.com/experimentation/statistics#exposures. Flagsmith event delivery is at-least-once; occurrence metrics are unaffected by retries: https://docs.flagsmith.com/experimentation/create-metrics.

---

## 5. How results will be exposed in ConvertX

1. Backend calls documented `POST .../results/refresh/` (respecting 5-minute refresh and 429) then `GET .../results/`.
2. Only fields returned by Flagsmith are displayed and are labelled “Flagsmith API” with an “as of” timestamp where supplied.
3. If Flagsmith returns null/pending or the beta API lacks fields, the UI shows “Results available in Flagsmith dashboard” plus a deep link built from `FLAGSMITH_DASHBOARD_URL/project/<project_id>/environment/<environment_key>/experiments/<experiment_id>` (link format from https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent).
4. ConvertX’s own Postgres counts are shown in a separate card labelled “ConvertX event store (not Flagsmith results)”. They are never merged with Flagsmith figures.
5. Bayesian values (win probability, lift, credible interval) are **only** taken from Flagsmith’s `statistics` response or linked dashboard. No local Bayesian computation will be implemented or mislabelled.
6. Winner confirmation: UI requires explicit typed confirmation, then backend calls documented `POST .../complete/` with the selected variant ID on the **same flag ID** created/configured at experiment creation.

---

## 6. Blockers requiring owner input

Real-mode verification stops here because the required capability needs a paid/trial plan, credentials, and a dashboard-only warehouse setup. Mock mode is explicitly labelled and is not presented as real Flagsmith.

1. **Flagsmith project with Experimentation enabled** — Start-Up trial or paid plan (free plan does not list A/B + MVT Testing): https://flagsmith.com/pricing.
2. **Connected warehouse** — enable the managed Flagsmith warehouse in Environment Settings › Warehouse (dashboard action; no documented API): https://docs.flagsmith.com/experimentation/connect-a-warehouse/. First event may take up to a few hours to mark connected.
3. **Backend-only secret** — Organisation Management API token (`Api-Key <token>`) supplied via local backend `.env`, never pasted into frontend/build logs: https://docs.flagsmith.com/integrating-with-flagsmith/flagsmith-api-overview/management-api/authentication.
4. **Public identifiers** — client-side environment key, project ID, environment API key/ID, dashboard URL.
5. **Ollama server (optional for real AI generation)** — the app supports a deterministic mock provider for tests without it, but a real demo needs a reachable `OLLAMA_BASE_URL` and an installed `OLLAMA_MODEL`. No LLM API key is required.

Once these are available, run the real integration test and the owner-supplied Flagsmith dashboard verification. Until then, all local proof runs in mock mode and every mocked response is labelled `MOCKED`.
