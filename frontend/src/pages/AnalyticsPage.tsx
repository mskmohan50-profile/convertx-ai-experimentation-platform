import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnalyticsView } from '@/components/analytics/AnalyticsView';
import {
  Alert,
  Button,
  Card,
  DataBoundary,
  Input,
  PageHeader,
  SectionHeading,
  SegmentedControl,
} from '@/components/ui';
import { apiGet, apiPost } from '@/lib/api';
import { useApiResource } from '@/lib/useApiResource';
import type { AnalyticsResponse, Experiment } from '@/types';

export function AnalyticsPage() {
  const { id } = useParams<{ id: string }>();
  const [mode, setMode] = useState<'real' | 'simulated'>('real');
  const [seed, setSeed] = useState('42');
  const [visitors, setVisitors] = useState('1000');
  const [simulating, setSimulating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rollingOut, setRollingOut] = useState(false);

  const experiment = useApiResource<Experiment>(() => apiGet<Experiment>(`/experiments/${id}`), [id]);
  const analytics = useApiResource<AnalyticsResponse>(
    () => apiGet<AnalyticsResponse>(`/experiments/${id}/analytics?mode=${mode}`),
    [id, mode],
  );

  async function runSimulation() {
    setSimulating(true);
    setActionError(null);
    try {
      await apiPost(`/experiments/${id}/simulate`, {
        seed: Number(seed) || 0,
        visitors: Math.max(10, Number(visitors) || 1000),
      });
      if (mode === 'simulated') analytics.reload();
      else setMode('simulated');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  }

  async function rollout(winnerVariantId: string) {
    setActionError(null);
    setRollingOut(true);
    try {
      await apiPost(`/experiments/${id}/rollout`, {
        winner_variant_id: winnerVariantId,
        confirmed: true,
      });
      analytics.reload();
      experiment.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Rollout failed.');
      throw error;
    } finally {
      setRollingOut(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Analytics"
        title={experiment.data?.name ?? 'Experiment analytics'}
        description="Real Flagsmith results and ConvertX events are separate by design. Simulations are always badged."
        actions={<Link to={`/experiments/${id}`}><Button variant="secondary">Back to manager</Button></Link>}
      />

      {actionError && <div className="mb-6"><Alert tone="red" title="Action failed">{actionError}</Alert></div>}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <SegmentedControl
          label="Analytics data mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'real', label: 'Real events' },
            { value: 'simulated', label: 'Simulated' },
          ]}
        />
        <span className="text-xs text-slate-400">
          {mode === 'real'
            ? 'Showing real event data only. No simulated rows are included.'
            : 'Showing seeded simulation only. A SIMULATED DATA badge is present on every panel.'}
        </span>
      </div>

      <Card className="mb-6">
        <SectionHeading title="Deterministic simulation" description="Generate repeatable traffic from a fixed seed. Results are clearly labelled and never merged with real data." />
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Input label="Seed" type="number" value={seed} onChange={(event) => setSeed(event.target.value)} />
          <Input label="Visitors" type="number" min={10} value={visitors} onChange={(event) => setVisitors(event.target.value)} />
          <Button onClick={() => void runSimulation()} loading={simulating}>Run simulation</Button>
        </div>
      </Card>

      <DataBoundary
        state={analytics}
        loadingLabel="Loading analytics…"
        emptyTitle="No analytics available"
        emptyMessage="Start the experiment and collect events, or run a clearly-labelled simulation."
      >
        {(data) => (
          <AnalyticsView data={data} mode={mode} onRollout={rollout} rollingOut={rollingOut} />
        )}
      </DataBoundary>
    </div>
  );
}
