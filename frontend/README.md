# ConvertX frontend

React 18 + TypeScript + Vite + Tailwind CSS v3 + Framer Motion + Recharts + React Router + Axios.

## Commands

```bash
npm install
npm run build          # tsc --noEmit && vite build
npm test               # Vitest component tests
npm run typecheck      # plain tsc --noEmit
npm run typecheck:e2e  # E2E spec typecheck (no browser required)
npm run e2e            # Playwright, requires `npx playwright install chromium`
```

## Testing-only dependencies

`vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`,
`jsdom`, and `@playwright/test` are declared in `devDependencies` **only** for tests. They are not
imported by application code and are absent from the production multi-stage Docker image.

## Flagsmith configuration

Only `VITE_FLAGSMITH_ENVIRONMENT_KEY` (the public client-side environment key) is read by this
frontend. Management API tokens, organisation tokens, project IDs used with the Management API, and
warehouse credentials are backend-only and never appear in this directory or the build output.

The client SDK is used exclusively through documented methods: `createFlagsmithInstance()`,
`FlagsmithProvider`, `init({ environmentID, identity, enableEvents: true, ... })`, `identify()`,
`setTraits()`, `useExperiment()` / `getExperimentFlag()`, `trackEvent()`, and `flushEvents()`.

When no public key is configured (or a URL contains `?mock=1`), `/p/:slug` runs in a clearly
labelled deterministic mock mode: the visitor gets a stable variant from a hash of their persisted
anonymous GUID, events are posted only to the ConvertX backend, and no Flagsmith SDK is used. This
allows local development and E2E runs without credentials. Real Flagsmith Experimentation also
requires owner-supplied credentials, a connected warehouse, and a plan with A/B + MVT enabled —
see `docs/FLAGSMITH_NOTES.md`; the UI never presents mock figures as Flagsmith results.

## Security notes

- JWTs are kept in memory and mirrored to `sessionStorage` only (never `localStorage`), cleared on
  logout and on a 401 response. A production deployment should additionally use an httpOnly cookie
  refresh flow implemented by the backend.
- Analytics never computes its own win probability or lift. Those values render only when present
  in `flagsmith.statistics` from the backend's Flagsmith results API; otherwise a dashboard link is
  shown.
- Data views use a shared state boundary with loading, empty, error, and 429 (rate-limit) states.
- Simulated views display a persistent `SIMULATED DATA` badge and are never merged with real results.
