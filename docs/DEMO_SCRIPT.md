# ConvertX 3-minute hackathon demo script

Before starting: backend `FLAGSMITH_MODE=real`, a Start-Up/trial Flagsmith project with a connected warehouse, `backend/.env` populated with the Management API token and IDs, and `VITE_FLAGSMITH_ENVIRONMENT_KEY` set to the matching **client-side** key. No server secret is present in the frontend.

## 0:00–0:25 — The problem

> "Landing pages get opinions. ConvertX gets evidence. We connect real Flagsmith multivariate flags to a page builder, send real visitor events, and roll out winners through the same flag — no local fake statistics."

Show the marketing homepage at `http://localhost:3000`, then log in.

## 0:25–0:55 — Build and generate

1. Open **Pages → New page**.
2. Add a control variant: headline, description, CTA, image URL.
3. Click **AI Generate**. Show the editable suggestions, change one headline, save as version 2.
4. In **Real-time style**, change the accent color and switch to **Centered**. Show the preview updating instantly, then save again. Click **Show real page** in **Pages** to prove the same theme is on `/p/<slug>`.

Say: "Style is saved with the page, not faked in the preview. The public endpoint returns the same validated theme for both variants. The provider is configurable; with `LLM_PROVIDER=ollama` it uses an open-source local Ollama model, otherwise a clearly labelled deterministic mock."

## 0:55–1:30 — Launch a real Flagsmith experiment

1. Open **Experiments → New experiment**, select the page, enter a hypothesis, set 50/50 split and `signup_completed` metric.
2. Click **Create experiment**, then open the manager and click **Start**.
3. Show the flag name in the detail view and open the linked Flagsmith Experiments dashboard page.

Say: "That created a multivariate flag and a keyed treatment through Flagsmith's documented Management API. The warehouse was verified before launch."

## 1:30–2:05 — Two visitors, two variants

1. Open the public page `/p/<slug>` with visitor GUID `demo-visitor-aaa`. Show variant A.
2. Open a second browser profile/tab with GUID `demo-visitor-bbb`. Show variant B.
3. Click CTA on both; show events appearing in the ConvertX event store table.

Say: "Assignment is Flagsmith bucketing by identity; events are deduplicated by idempotency key in Postgres and sent to Flagsmith with the documented SDK event API."

## 2:05–2:35 — Results with honest sources

1. Open **Analytics**.
2. Show side-by-side cards:
   - **Flagsmith API** — exposures, conversions, win probability/lift only when returned by Flagsmith, plus the dashboard link.
   - **ConvertX event store (not Flagsmith results)** — Postgres counts.
3. If results are pending, say: "Flagsmith computes on demand; results are still pending, so we show the dashboard link instead of inventing a winner."

## 2:35–2:55 — Confirm and roll out

1. Click **Roll out winner**.
2. Type `ROLL OUT` to confirm.
3. Submit. Show status becomes `completed` and the same Flagsmith flag now serves the selected variant.

Say: "The confirmation calls Flagsmith's documented complete-experiment endpoint with `rollout_decision: variant` on the same flag ID."

## 2:55–3:00 — Simulation footnote

Toggle **Simulation mode**. Show the `SIMULATED DATA` badge on the chart/table.

> "Simulated traffic is deterministic, stored with `is_simulated`, and never merged into real results. ConvertX is honest about where every number comes from."

---

## Verification commands to show if asked

```bash
cd backend && .venv/Scripts/python -m pytest -q
cd frontend && npm run build && npm test -- --run
grep -R "FLAGSMITH_API_TOKEN\|Api-Key" frontend/dist || echo "No server secrets in frontend bundle"
```
