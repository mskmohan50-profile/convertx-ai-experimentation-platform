import { expect, test, type Route } from '@playwright/test';
import { selectMockVariant } from '../src/lib/mockAssignment';

interface MockVariant {
  key: string;
  headline: string;
  description: string;
  cta_text: string;
  image_url: string;
}

const mockVariants: MockVariant[] = [
  { key: 'control', headline: 'Control hero', description: 'Control description', cta_text: 'Start free', image_url: '' },
  { key: 'treatment', headline: 'Treatment hero', description: 'Treatment description', cta_text: 'Try ConvertX', image_url: '' },
];

async function fulfillJson(route: Route, status: number, body: unknown) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

test('creates an experiment and assigns different variants to two visitor IDs (mock mode)', async ({ page }) => {
  test.info().annotations.push({
    type: 'flagsmith-mode',
    description:
      'Mock mode: no real Flagsmith credentials or warehouse are required. Variant assignment is deterministic from the visitor GUID and labelled demo mode in the UI.',
  });
  console.log('[ConvertX E2E] Running in mock mode; no real Flagsmith API calls are made.');

  const createdExperiments: Array<Record<string, unknown>> = [];
  const postedEvents: Array<Record<string, unknown>> = [];

  await page.route('**/api/v1/auth/login', (route) =>
    fulfillJson(route, 200, {
      access_token: 'e2e.jwt.token',
      user: { id: 1, email: 'growth@example.com', full_name: 'Growth Tester' },
      workspace: { id: 1, name: 'E2E Workspace', plan: 'growth' },
    }),
  );
  await page.route('**/api/v1/auth/me', (route) =>
    fulfillJson(route, 200, {
      user: { id: 1, email: 'growth@example.com', full_name: 'Growth Tester' },
      workspace: { id: 1, name: 'E2E Workspace', plan: 'growth' },
    }),
  );
  await page.route('**/api/v1/pages', (route) =>
    fulfillJson(route, 200, [
      {
        id: 77,
        name: 'Signup page',
        slug: 'signup',
        status: 'published',
        headline: 'Control hero',
        description: 'Control description',
        cta_text: 'Start free',
        image_url: '',
      },
    ]),
  );
  await page.route('**/api/v1/experiments', async (route) => {
    if (route.request().method() === 'POST') {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      const experiment = {
        id: 101,
        name: String(body.name ?? 'E2E experiment'),
        hypothesis: String(body.hypothesis ?? ''),
        page_id: 77,
        status: 'draft',
        flag_name: 'convertx_e2e_flag',
        metric_event: String(body.metric_event ?? 'signup_completed'),
        traffic_allocation: Number(body.traffic_allocation ?? 50),
        control_variant: mockVariants[0],
        treatment_variant: mockVariants[1],
        slug: 'e2e-signup',
        created_at: '2026-11-29T10:00:00Z',
      };
      createdExperiments.push(experiment);
      await fulfillJson(route, 201, experiment);
      return;
    }
    await fulfillJson(route, 200, createdExperiments);
  });
  await page.route('**/api/v1/experiments/*/analytics*', (route) =>
    fulfillJson(route, 200, {
      simulated: false,
      convertx: { variants: [], timeline: [] },
      flagsmith: { available: false, source: 'Flagsmith results API', variants: [], statistics: null },
    }),
  );
  await page.route('**/api/v1/public/experiments/e2e-signup', (route) =>
    fulfillJson(route, 200, {
      flag_name: 'convertx_e2e_flag',
      name: 'E2E signup experiment',
      variants: mockVariants,
      metric_event: 'signup_completed',
      status: 'running',
      experiment_id: 101,
    }),
  );
  await page.route('**/api/v1/events', async (route) => {
    postedEvents.push((route.request().postDataJSON() ?? {}) as Record<string, unknown>);
    await fulfillJson(route, 201, { ok: true });
  });

  // Authenticate through the real UI.
  await page.goto('/login');
  await page.getByLabel('Work email').fill('growth@example.com');
  await page.getByLabel('Password').fill('correct-horse');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Create the experiment through the real form.
  await page.goto('/experiments');
  await page.getByRole('button', { name: 'New experiment' }).click();
  await page.getByLabel('Experiment name').fill('E2E signup hero');
  await page.getByLabel('Hypothesis').fill('An outcome-led headline increases signups.');
  await page.getByLabel('Landing page').selectOption({ label: 'Signup page' });
  await page.getByLabel('Control key').fill('control');
  await page.getByLabel('Control headline').fill('Control hero');
  await page.getByLabel('Treatment key').fill('treatment');
  await page.getByLabel('Treatment headline').fill('Treatment hero');
  await page.getByRole('button', { name: 'Create experiment' }).click();

  await expect(page.getByText('convertx_e2e_flag').first()).toBeVisible();
  expect(createdExperiments).toHaveLength(1);

  // Pick two deterministic visitor IDs that the mock assignment maps to different variants.
  const candidates = Array.from({ length: 40 }, (_, index) => `e2e-visitor-${index}`);
  const controlVisitor = candidates.find(
    (id) => selectMockVariant(mockVariants, id, 'convertx_e2e_flag')?.key === 'control',
  );
  const treatmentVisitor = candidates.find(
    (id) => selectMockVariant(mockVariants, id, 'convertx_e2e_flag')?.key === 'treatment',
  );
  expect(controlVisitor).toBeTruthy();
  expect(treatmentVisitor).toBeTruthy();

  await page.goto(`/p/e2e-signup?mock=1&visitor=${controlVisitor}`);
  const firstHeadline = await page.locator('h1').first().innerText();
  await expect(page.getByText('Demo assignment · no Flagsmith credentials')).toBeVisible();

  await page.goto(`/p/e2e-signup?mock=1&visitor=${treatmentVisitor}`);
  const secondHeadline = await page.locator('h1').first().innerText();

  expect(new Set([firstHeadline, secondHeadline]).size).toBe(2);
  expect([firstHeadline, secondHeadline].sort()).toEqual(['Control hero', 'Treatment hero']);
  expect(postedEvents.filter((event) => event.event_name === 'page_view')).toHaveLength(2);
  expect(new Set(postedEvents.map((event) => event.variant_key))).toEqual(new Set(['control', 'treatment']));

  console.log(
    `[ConvertX E2E] ${controlVisitor} saw "${firstHeadline}"; ${treatmentVisitor} saw "${secondHeadline}".`,
  );
});
