import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataBoundary,
  Input,
  Modal,
  PageHeader,
  SectionHeading,
  Select,
  Textarea,
} from '@/components/ui';
import { apiGet, apiPost } from '@/lib/api';
import { EXPERIMENT_EVENTS } from '@/lib/events';
import { formatDate } from '@/lib/format';
import { useApiResource } from '@/lib/useApiResource';
import type { Experiment, LandingPage } from '@/types';

interface ExperimentsData {
  experiments: Experiment[];
  pages: LandingPage[];
}

const statusTone = {
  draft: 'neutral',
  running: 'green',
  paused: 'amber',
  finished: 'blue',
  completed: 'blue',
  archived: 'neutral',
} as const;

export function ExperimentsPage() {
  const resource = useApiResource<ExperimentsData>(async () => {
    const [experiments, pages] = await Promise.all([
      apiGet<Experiment[]>('/experiments'),
      apiGet<LandingPage[]>('/pages'),
    ]);
    return { experiments, pages };
  }, []);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    hypothesis: '',
    page_id: '',
    control_key: 'control',
    control_headline: '',
    treatment_key: 'treatment',
    treatment_headline: '',
    traffic_allocation: '50',
    metric_event: 'signup_completed' as (typeof EXPERIMENT_EVENTS)[number],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Experiment | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function createExperiment() {
    setBusy(true);
    setError(null);
    try {
      const response = await apiPost<Experiment | { experiment: Experiment }>('/experiments', {
        name: form.name,
        hypothesis: form.hypothesis,
        page_id: form.page_id,
        metric_event: form.metric_event,
        traffic_allocation: Number(form.traffic_allocation),
        status: 'draft',
        control_variant: { key: form.control_key, headline: form.control_headline || form.control_key },
        treatment_variant: { key: form.treatment_key, headline: form.treatment_headline || form.treatment_key },
      });
      const experiment = 'experiment' in response ? response.experiment : response;
      setCreated(experiment);
      setOpen(false);
      resource.reload();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the experiment.');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(experiment: Experiment, action: 'start' | 'pause' | 'finish') {
    setActionError(null);
    try {
      await apiPost(`/experiments/${experiment.id}/${action}`);
      resource.reload();
    } catch (statusError) {
      setActionError(statusError instanceof Error ? statusError.message : `Could not ${action} this experiment.`);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Growth lab"
        title="Experiments"
        description="Create flag-backed tests and manage their lifecycle with a clear audit trail."
        actions={<Button onClick={() => setOpen(true)}>New experiment</Button>}
      />

      {created && (
        <div className="mb-6">
          <Alert tone="green" title="Experiment created">
            <span className="font-semibold text-white">{created.name}</span> is ready.{' '}
            Flagsmith flag: <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">{created.flag_name || 'pending provisioning'}</code>.{' '}
            <Link className="font-semibold underline" to={`/experiments/${created.id}`}>Open manager →</Link>
          </Alert>
        </div>
      )}
      {actionError && <div className="mb-6"><Alert tone="red" title="Action failed">{actionError}</Alert></div>}

      <DataBoundary
        state={resource}
        loadingLabel="Loading experiments…"
        emptyTitle="No experiments yet"
        emptyMessage="Create a control/treatment test to start learning from your traffic."
        emptyAction={<Button onClick={() => setOpen(true)}>Create an experiment</Button>}
      >
        {(data) => (
          <div className="space-y-5">
            {data.experiments.map((experiment) => (
              <Card key={experiment.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-lg font-semibold text-white">{experiment.name}</h2>
                      <Badge tone={statusTone[experiment.status] ?? 'neutral'}>{experiment.status}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-slate-400">{experiment.hypothesis || 'No hypothesis recorded.'}</p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                      <span>
                        Flagsmith flag:{' '}
                        <code className="rounded bg-white/[0.08] px-1.5 py-0.5 text-violet-200">
                          {experiment.flag_name || 'not provisioned'}
                        </code>
                      </span>
                      <span>Metric: {experiment.metric_event || 'signup_completed'}</span>
                      <span>Split: {experiment.traffic_allocation ?? 50}/{(100 - (experiment.traffic_allocation ?? 50))}</span>
                      <span>Created {formatDate(experiment.created_at)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {experiment.status === 'draft' && (
                      <Button size="sm" onClick={() => void changeStatus(experiment, 'start')}>Start</Button>
                    )}
                    {experiment.status === 'running' && (
                      <Button size="sm" variant="secondary" onClick={() => void changeStatus(experiment, 'pause')}>Pause</Button>
                    )}
                    {(experiment.status === 'running' || experiment.status === 'paused') && (
                      <Link to={`/experiments/${experiment.id}/analytics`}>
                        <Button size="sm" variant="secondary">Finish with confirmation</Button>
                      </Link>
                    )}
                    <Link to={`/experiments/${experiment.id}`}><Button size="sm" variant="ghost">Details</Button></Link>
                    <Link to={`/experiments/${experiment.id}/analytics`}><Button size="sm" variant="ghost">Analytics</Button></Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </DataBoundary>

      <Modal open={open} onClose={() => setOpen(false)} title="Create an experiment">
        <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
          {error && <Alert tone="red" title="Could not create experiment">{error}</Alert>}
          <Input label="Experiment name" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Signup hero test" />
          <Textarea label="Hypothesis" value={form.hypothesis} onChange={(event) => update('hypothesis', event.target.value)} placeholder="We believe a outcome-led headline will increase completed signups." />
          <Select label="Landing page" value={form.page_id} onChange={(event) => update('page_id', event.target.value)}>
            <option value="">Select a page</option>
            {resource.data?.pages.map((page) => (
              <option key={page.id} value={String(page.id)}>{page.name}</option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Control key" value={form.control_key} onChange={(event) => update('control_key', event.target.value)} />
            <Input label="Control headline" value={form.control_headline} onChange={(event) => update('control_headline', event.target.value)} />
            <Input label="Treatment key" value={form.treatment_key} onChange={(event) => update('treatment_key', event.target.value)} />
            <Input label="Treatment headline" value={form.treatment_headline} onChange={(event) => update('treatment_headline', event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Treatment traffic (%)"
              type="number"
              min={1}
              max={99}
              value={form.traffic_allocation}
              onChange={(event) => update('traffic_allocation', event.target.value)}
            />
            <Select label="Conversion metric" value={form.metric_event} onChange={(event) => update('metric_event', event.target.value)}>
              {EXPERIMENT_EVENTS.map((event) => <option key={event} value={event}>{event}</option>)}
            </Select>
          </div>
          <SectionHeading title="What happens next" description="ConvertX creates the multivariate flag and variant keys on the same Flagsmith flag before the experiment is started." />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => void createExperiment()} loading={busy} disabled={!form.name.trim() || !form.page_id}>Create experiment</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
