# ConvertX

Full-stack SaaS for landing-page A/B experimentation powered by **real Flagsmith multivariate flags and Experimentation APIs**. Create pages, generate variants, launch experiments on the same Flagsmith flag, track deduplicated visitor events, read Flagsmith-sourced results, and roll out a winner only after explicit confirmation.

> Research gate completed first: [`docs/FLAGSMITH_NOTES.md`](docs/FLAGSMITH_NOTES.md). No Flagsmith endpoint or SDK method in this repository was invented.

---

## Stack

- **Web:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, React Router, Axios, `@flagsmith/flagsmith` 12.4+
- **API:** FastAPI, Pydantic, SQLAlchemy 2.0, Alembic, PostgreSQL, JWT, httpx
- **LLM:** Self-hosted Ollama (`POST /api/chat`) using open-source models, with a deterministic mock provider
- **Infra:** Docker Compose, Render (API + Postgres), Vercel (web)
- **Tests:** pytest, Vitest + Testing Library, Playwright

### Dependency justification (required by scope)

All product dependencies are in the fixed stack. The following supporting packages are included only for the stated reason:

| Package | Why |
| --- | --- |
| `uvicorn[standard]` | ASGI server required to run FastAPI. |
| `psycopg[binary]` | PostgreSQL driver required by SQLAlchemy. |
| `pydantic-settings` | Typed env-based settings for Pydantic/FastAPI. |
| `PyJWT` | JWT issue/verify for the specified auth model. |
| `passlib[bcrypt]` | bcrypt password hashing (explicitly allowed by the task). |
| `httpx` | Only stdlib-grade async HTTP client used for documented Flagsmith/Ollama APIs and FastAPI TestClient. |
| Ollama (optional Docker profile) | Open-source local LLM server used for real generation; no Python/JS package dependency. |
| `alembic` | Required for migrations. |
| `pytest` | Required backend unit/auth/API/idempotency tests. |
| `@vitejs/plugin-react`, `postcss`, `autoprefixer` | Required Vite/Tailwind build tooling. |
| `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom` | Required React component tests. |
| `@playwright/test` | Explicitly required E2E tests for experiment creation and visitor assignment. |

---

## Quick start

### Docker Compose (recommended)

```bash
cp .env.example .env
# Optional but recommended for real Flagsmith/Ollama: create backend/.env from backend/.env.example
docker compose up --build
```

- Web: http://localhost:3000
- API: http://localhost:8000/docs
- Postgres: localhost:5432

Compose starts in `FLAGSMITH_MODE=mock` when no `backend/.env` is present, so the UI and tests are usable without secrets. **Real Flagsmith verification requires the paid/trial setup below.**

For real local AI generation, start the optional open-source Ollama profile and pull a model:

```bash
docker compose --profile ollama up --build
docker compose --profile ollama exec ollama ollama pull llama3.2
```

Then set `LLM_PROVIDER=ollama` in `backend/.env`. The backend reaches Ollama at `http://ollama:11434` inside Compose (override `OLLAMA_BASE_URL` in root `.env` for a host/remote server).

### Local without Docker

```bash
# Backend
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# macOS/Linux: .venv/bin/pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Frontend
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

---

## Flagsmith configuration (real mode)

Native Experimentation/A-B + MVT is **not on the Flagsmith Free plan** (see [pricing](https://flagsmith.com/pricing)). You need a Start-Up trial or paid project, or a self-hosted instance with Experimentation enabled.

1. In Flagsmith Cloud, open **Organisation Settings → API Access → Create API Key**. Put the token in `backend/.env` as `FLAGSMITH_API_TOKEN`. It is a server secret and must never enter frontend code or build output.
2. Open **Environment Settings → Warehouse**, enable the **Flagsmith** managed warehouse, and wait for status `Connected`. This is a dashboard-only action; ConvertX verifies it with `GET /api/v1/environments/{key}/warehouse-connections/` and will not invent an enable endpoint.
3. Copy the **client-side environment key** from Environment settings into `VITE_FLAGSMITH_ENVIRONMENT_KEY` (safe for the browser) and the environment API key/ID into backend env vars.
4. Set `FLAGSMITH_MODE=real`.
5. Fill `FLAGSMITH_PROJECT_ID`, `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_ENVIRONMENT_ID`, and `FLAGSMITH_DASHBOARD_URL`.

ConvertX then uses only documented endpoints:

- creates/updates the multivariate flag via Management API `POST /api/v1/projects/{id}/features/` and `POST .../mv-options/` with stable variant keys;
- creates/updates the conversion metric via `POST /api/v1/environments/{key}/experiment-metrics/`;
- creates/starts/pauses the experiment via documented experiment endpoints;
- records exposures/conversions in the browser with `enableEvents`, `getExperimentFlag`, `useExperiment`, `trackEvent`, and `flushEvents`;
- reads `GET .../experiments/{id}/results/` and `GET .../exposures/`;
- ends and rolls out with `POST .../experiments/{id}/complete/` using the same flag ID.

Full endpoint/method/config inventory with URLs: [`docs/FLAGSMITH_NOTES.md`](docs/FLAGSMITH_NOTES.md).

### Honest results policy

- Bayesian win probability, lift, credible interval, and winner verdict appear **only** when returned by Flagsmith's documented results API. Otherwise the UI links to the real Flagsmith dashboard.
- ConvertX Postgres counts are displayed in a separate card labelled **“ConvertX event store (not Flagsmith results)”**.
- Simulated traffic uses `is_simulated=true`, deterministic seeds, and a visible **SIMULATED DATA** badge. Simulated and real data are never merged in one view.

---

## AI provider

ConvertX uses **Ollama**, an open-source local LLM server, for real generation. Set `LLM_PROVIDER=ollama` in `backend/.env`, point `OLLAMA_BASE_URL` at a reachable Ollama server (`http://localhost:11434` for a host install; `http://ollama:11434` in Compose), choose an installed `OLLAMA_MODEL` (default `llama3.2`), and optionally raise `OLLAMA_TIMEOUT_SECONDS` for slower hardware. ConvertX calls only the documented native endpoint `POST /api/chat` with `stream: false` and a JSON schema for structured output. No API key is required.

Endpoint reference: [Ollama chat API](https://docs.ollama.com/api/chat).

Without Ollama running, `LLM_PROVIDER=mock` returns deterministic, clearly labelled suggestions that remain editable before saving.

---

## Landing page styling and real pages

The builder includes a **Real-time style** panel with accent/background/text color pickers, a split/centered layout switch, and left/right image placement for split layout. Changes render instantly in the live preview and are persisted with `LandingPage.theme` (validated hex colors plus enum layout) on the next **Save as new version**. The public endpoint returns the same theme, so `/p/<slug>` renders the saved style for both control and treatment variants.

The **Pages** screen shows each page's themed preview plus a **Show real page** button that opens the actual `/p/<slug>` route in a modal, and an **Open new tab** link for the full visitor experience.

## Real image library

The page builder includes an image library for existing image-bearing fields (hero image and variant image URLs). It provides 10 categories: Coffee Shop, Restaurant & Food, Real Estate, Hotel & Resort, Gym & Fitness, Fashion & Clothing, E-commerce Products, Beauty & Salon, Technology & SaaS, and Travel & Photography.

- **Backend-only providers:** configure `UNSPLASH_ACCESS_KEY` and/or `PEXELS_API_KEY` in `backend/.env` (never in frontend env vars). The backend calls Unsplash/Pexels APIs and returns normalized image metadata with attribution.
- **Fallback mode:** when no provider key is configured, the API returns curated real Unsplash photographs so the editor remains usable; responses report `provider: "fallback"`.
- **Uploads:** users can upload JPG/PNG/WebP images (validated, max 5MB by default). Files are stored in `UPLOAD_DIR` (default `backend/uploads`) and served by FastAPI at `/api/v1/images/uploads/...`.
- **Behavior:** clicking the hero image in the builder preview opens the library; selecting/replacing an image updates live preview immediately, saves the URL in existing page content on save, and the published `/p/{slug}` renders the same image. Attribution/source links are shown in the picker.

---

## Data model

Alembic migrations `backend/alembic/versions/001_initial.py`, `002_api_compat.py`, and `003_page_theme.py` create:

`users`, `workspaces`, `landing_pages`, `page_variants`, `experiments`, `experiment_events`, `visitors`, `experiment_results`, `activity_logs`.

`landing_pages.theme` stores validated style JSON (hex colors plus split/centered layout and image position). Indexes cover all FKs, `(experiment_id, visitor_id)`, event timestamps, and the idempotency uniqueness constraint that prevents duplicate event counting. `alembic upgrade head` is idempotent and runs automatically at backend startup (disable only with `RUN_DB_MIGRATIONS_ON_STARTUP=0`); Docker/Render also run it explicitly before `uvicorn`.

---

## Tests

```bash
# Backend (includes the exact frontend API-contract workflow in tests/test_frontend_contract.py)
cd backend
.venv/Scripts/python -m pytest -q

# Frontend
cd frontend
npm run build
npm test -- --run
npx tsc --noEmit
npx tsc --noEmit -p tsconfig.e2e.json
npx playwright test            # requires browsers; mocked Flagsmith when no real credentials

# Secret leak check
grep -R "FLAGSMITH_API_TOKEN\|Api-Key" frontend/dist || echo "No server secrets in frontend bundle"
```

Flagsmith tests are explicitly split: mocked tests always run; the real integration test skips unless `FLAGSMITH_MODE=real` plus credentials are present. Test output states which path ran.

---

## Deploy

### Render

`render.yaml` defines the managed Postgres, backend web service (`alembic upgrade head && uvicorn ...`), and static web service. Set the `sync: false` env vars in the Render dashboard, including `OLLAMA_BASE_URL` pointing to a reachable Ollama server (never `localhost`). Never put `FLAGSMITH_API_TOKEN` in `vercel.json` or Vercel env vars.

### Vercel

`vercel.json` builds `frontend/` with Vite and publishes `frontend/dist`. Set only public `VITE_API_URL` and `VITE_FLAGSMITH_ENVIRONMENT_KEY` in Vercel. SPA rewrites are included.

---

## Demo

See [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) for a 3-minute hackathon script, including two visitor IDs receiving different variants and the explicit winner-confirmation step.

---

## Verification record

Milestone-by-milestone command evidence is in [`docs/VERIFICATION.md`](docs/VERIFICATION.md). Nothing is marked verified without command output. Local mock-mode verification is complete; real Flagsmith and deployment remain blocked on owner credentials/approval.
