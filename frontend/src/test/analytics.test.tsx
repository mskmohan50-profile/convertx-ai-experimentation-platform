import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnalyticsView } from '@/components/analytics/AnalyticsView';
import type { AnalyticsResponse } from '@/types';

function makeData(overrides: Partial<AnalyticsResponse> = {}): AnalyticsResponse {
  return {
    simulated: false,
    convertx: {
      variants: [
        { key: 'control', visitors: 1000, conversions: 80, conversion_rate: 0.08 },
        { key: 'treatment', visitors: 1000, conversions: 110, conversion_rate: 0.11 },
      ],
      timeline: [
        { date: '2026-11-01', visitors: 200, conversions: 12 },
        { date: '2026-11-02', visitors: 260, conversions: 21 },
      ],
    },
    flagsmith: {
      available: false,
      source: 'Flagsmith results API',
      variants: [],
      statistics: null,
      as_of: null,
      dashboard_url: 'https://app.flagsmith.com/project/1/environment/key/experiments/9',
    },
    ...overrides,
  };
}

describe('AnalyticsView', () => {
  it('labels every simulated panel with a visible SIMULATED DATA badge', () => {
    const data = makeData({ simulated: true });
    render(<AnalyticsView data={data} mode="simulated" onRollout={vi.fn()} />);

    const badges = screen.getAllByText(/SIMULATED DATA/i);
    expect(badges.length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByRole('button', { name: /roll out selected variant/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Simulated data must never trigger a live rollout/i)).toBeInTheDocument();
    expect(screen.getByText(/Every chart and table below is generated from seeded simulated traffic/i)).toBeInTheDocument();
  });

  it('hides win probability and lift when Flagsmith returns no statistics', () => {
    const data = makeData({
      flagsmith: {
        ...makeData().flagsmith,
        available: true,
      },
    });
    render(<AnalyticsView data={data} mode="real" onRollout={vi.fn()} />);

    expect(screen.queryByText('Win probability')).not.toBeInTheDocument();
    expect(screen.queryByText('Lift')).not.toBeInTheDocument();
    expect(screen.getByText(/Bayesian statistics are pending/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open results in Flagsmith dashboard/i })).toHaveAttribute(
      'href',
      'https://app.flagsmith.com/project/1/environment/key/experiments/9',
    );
  });

  it('renders only Flagsmith-supplied statistics', () => {
    const data = makeData({
      flagsmith: {
        available: true,
        source: 'Flagsmith results API',
        as_of: '2026-11-29T10:00:00Z',
        dashboard_url: 'https://app.flagsmith.com/experiments/9',
        statistics: { chance_to_win: 0.72, lift: 0.12, winner: 'treatment' },
        variants: [
          { key: 'control', id: 11, evaluations: 1000, conversions: 80, conversion_rate: 0.08 },
          { key: 'treatment', id: 12, evaluations: 1000, conversions: 110, conversion_rate: 0.11 },
        ],
      },
    });
    render(<AnalyticsView data={data} mode="real" onRollout={vi.fn()} />);

    expect(screen.getByText('Win probability')).toBeInTheDocument();
    expect(screen.getByText('72.0%')).toBeInTheDocument();
    expect(screen.getByText('12.0%')).toBeInTheDocument();
    expect(screen.getAllByText('treatment').length).toBeGreaterThanOrEqual(2);
  });

  it('accepts a variant key when Flagsmith results omit numeric IDs', async () => {
    const data = makeData({
      flagsmith: {
        available: true,
        variants: [{ key: 'treatment' }],
        statistics: { winner: 'treatment' },
      },
    });
    const user = userEvent.setup();
    render(<AnalyticsView data={data} mode="real" onRollout={vi.fn()} />);

    await user.click(screen.getByRole('radio', { name: 'treatment' }));
    await user.type(screen.getByLabelText('Type ROLL OUT to confirm'), 'ROLL OUT');
    expect(screen.getByRole('button', { name: /roll out selected variant/i })).toBeEnabled();
  });

  it('keeps winner options available when real statistics are present', async () => {
    const data = makeData({
      flagsmith: {
        available: true,
        variants: [{ key: 'control', variant_id: 11 }, { key: 'treatment', variant_id: 12 }],
        statistics: { chance_to_win: 0.8, winner: 'treatment' },
      },
    });
    const user = userEvent.setup();
    render(<AnalyticsView data={data} mode="real" onRollout={vi.fn()} />);

    await user.click(screen.getByRole('radio', { name: 'treatment' }));
    await user.type(screen.getByLabelText('Type ROLL OUT to confirm'), 'ROLL OUT');
    expect(screen.getByRole('button', { name: /roll out selected variant/i })).toBeEnabled();
  });
});
