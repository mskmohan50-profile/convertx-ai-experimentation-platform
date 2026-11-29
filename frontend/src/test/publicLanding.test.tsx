import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicLandingPage } from '@/pages/PublicLandingPage';
import type { PublicExperiment } from '@/types';

const mocks = vi.hoisted(() => {
  const instance = {
    identify: vi.fn().mockResolvedValue(undefined),
    trackEvent: vi.fn(),
    getExperimentFlag: vi.fn(),
    flushEvents: vi.fn().mockResolvedValue(undefined),
  };
  return {
    instance,
    apiGet: vi.fn(),
    postEvent: vi.fn(),
    useExperiment: vi.fn(),
    useFlagsmith: vi.fn(() => instance),
    useFlagsmithLoading: vi.fn(),
  };
});

vi.mock('@flagsmith/flagsmith', () => ({
  createFlagsmithInstance: vi.fn(() => mocks.instance),
}));

vi.mock('@flagsmith/flagsmith/react', () => ({
  FlagsmithProvider: ({ children }: { children: ReactNode }) => children,
  useExperiment: mocks.useExperiment,
  useFlagsmith: mocks.useFlagsmith,
  useFlagsmithLoading: mocks.useFlagsmithLoading,
}));

vi.mock('@/lib/api', () => ({
  apiGet: mocks.apiGet,
  apiPost: vi.fn(),
}));

vi.mock('@/lib/events', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/events')>();
  return { ...actual, postExperimentEventQuietly: mocks.postEvent };
});

const publicExperiment: PublicExperiment = {
  flag_name: 'convertx_signup_test',
  name: 'Signup hero test',
  experiment_id: 101,
  metric_event: 'signup_completed',
  status: 'running',
  theme: {
    accent_color: '#ff5722',
    accent_secondary_color: '#00ffaa',
    background_color: '#123456',
    text_color: '#ffffff',
    layout: 'centered',
    image_position: 'right',
    font_family: 'inter',
  },
  variants: [
    { key: 'control', headline: 'Control hero', description: 'Control description', cta_text: 'Start', image_url: '' },
    { key: 'treatment', headline: 'Treatment hero', description: 'Treatment description', cta_text: 'Try free', image_url: '' },
  ],
};

describe('PublicLandingPage Flagsmith assignment', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_FLAGSMITH_ENVIRONMENT_KEY', 'test-public-environment-key');
    mocks.apiGet.mockReset().mockResolvedValue(publicExperiment);
    mocks.postEvent.mockReset();
    mocks.instance.identify.mockReset().mockResolvedValue(undefined);
    mocks.instance.flushEvents.mockReset().mockResolvedValue(undefined);
    mocks.instance.trackEvent.mockClear();
    mocks.instance.getExperimentFlag.mockClear();
    mocks.useExperiment.mockReset().mockReturnValue({
      enabled: true,
      value: 'treatment',
      variant: 'treatment',
      experiment: { id: 1, name: 'Signup hero test', inExperiment: true },
    });
    mocks.useFlagsmithLoading.mockReset().mockReturnValue({
      error: null,
      isFetching: false,
      isLoading: true,
      source: 'SERVER',
    });
  });

  it('renders the variant returned by useExperiment and tracks exposure + events', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/p/signup-hero?plan=growth']}>
        <Routes>
          <Route path="/p/:slug" element={<PublicLandingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Treatment hero')).toBeInTheDocument();
    expect(screen.queryByText('Control hero')).not.toBeInTheDocument();
    expect(container.querySelector('section')).toHaveStyle({ backgroundColor: '#123456' });
    expect(mocks.useExperiment).toHaveBeenCalledWith('convertx_signup_test');

    await waitFor(() =>
      expect(mocks.instance.identify).toHaveBeenCalledWith(
        expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
        expect.objectContaining({ experiment_id: '101' }),
      ),
    );

    await waitFor(() =>
      expect(mocks.instance.trackEvent).toHaveBeenCalledWith(
        'page_view',
        expect.objectContaining({
          metadata: expect.objectContaining({ flag_name: 'convertx_signup_test' }),
        }),
      ),
    );

    await waitFor(() =>
      expect(mocks.postEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          experiment_id: 101,
          event_name: 'page_view',
          variant_key: 'treatment',
          idempotency_key: expect.stringContaining('sv:'),
        }),
      ),
    );
  });
});
