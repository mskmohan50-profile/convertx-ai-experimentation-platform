import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataBoundary,
  PageHeader,
  SectionHeading,
  StatCard,
} from '@/components/ui';
import { apiGet, apiPost } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useApiResource } from '@/lib/useApiResource';
import type { Experiment } from '@/types';

export function ExperimentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const resource = useApiResource<Experiment>(() => apiGet<Experiment>(`/experiments/${id}`), [id]);
  const [error, setError] = useState<string | null>(null);

  async function changeStatus(action: 'start' | 'pause' | 'finish') {
    setError(null);
    try {
      await apiPost(`/experiments/${id}/${action}`);
      resource.reload();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : `Could not ${action} experiment.`);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Experiment manager"
        title="Experiment details"
        description="Inspect configuration, lifecycle state, and the Flagsmith flag behind this test."
        actions={<Link to={`/experiments/${id}/analytics`}><Button>Open analytics</Button></Link>}
      />
      {error && <div className="mb-6"><Alert tone="red" title="Action failed">{error}</Alert></div>}

      <DataBoundary state={resource} loadingLabel="Loading experiment…" emptyTitle="Experiment not found">
        {(experiment) => (
          <div className="space-y-6">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-bold text-white">{experiment.name}</h2>
                    <Badge tone={experiment.status === 'running' ? 'green' : 'neutral'}>{experiment.status}</Badge>
                  </div>
                  <p className="mt-3 max-w-3xl text-sm text-slate-300">{experiment.hypothesis || 'No hypothesis recorded.'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {experiment.status === 'draft' && <Button size="sm" onClick={() => void changeStatus('start')}>Start experiment</Button>}
                  {experiment.status === 'running' && <Button size="sm" variant="secondary" onClick={() => void changeStatus('pause')}>Pause</Button>}
                  {(experiment.status === 'running' || experiment.status === 'paused') && (
                    <Link to={`/experiments/${experiment.id}/analytics`}>
                      <Button size="sm" variant="secondary">Finish with confirmation</Button>
                    </Link>
                  )}
                </div>
              </div>
            </Card>

            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Flagsmith flag" value={experiment.flag_name || 'Pending'} icon="⚑" />
              <StatCard label="Treatment split" value={`${experiment.traffic_allocation ?? 50}%`} icon="◫" accent="blue" />
              <StatCard label="Conversion metric" value={experiment.metric_event || '—'} icon="◎" accent="green" />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <SectionHeading title="Variants" description="Keys match the multivariate flag options." />
                <div className="space-y-3">
                  {[experiment.control_variant, experiment.treatment_variant].map((variant, index) => (
                    <div key={index} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-white">{variant?.key ?? (index === 0 ? 'control' : 'treatment')}</p>
                        <Badge tone={index === 0 ? 'neutral' : 'violet'}>{index === 0 ? 'Control' : 'Treatment'}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-slate-300">{variant?.headline || 'No headline configured'}</p>
                      {variant?.cta_text && <p className="mt-1 text-xs text-slate-400">CTA: {variant.cta_text}</p>}
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <SectionHeading title="Lifecycle" description="State changes are recorded by the backend." />
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4 border-b border-white/[0.06] pb-3">
                    <dt className="text-slate-400">Created</dt><dd className="text-white">{formatDate(experiment.created_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/[0.06] pb-3">
                    <dt className="text-slate-400">Started</dt><dd className="text-white">{formatDate(experiment.started_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/[0.06] pb-3">
                    <dt className="text-slate-400">Finished</dt><dd className="text-white">{formatDate(experiment.finished_at)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Page ID</dt><dd className="text-white">{String(experiment.page_id)}</dd>
                  </div>
                </dl>
                {experiment.dashboard_url && (
                  <a href={experiment.dashboard_url} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block rounded text-sm font-semibold text-electric-400 hover:underline">
                    Open in Flagsmith dashboard ↗
                  </a>
                )}
              </Card>
            </div>

            {experiment.slug && (
              <Card>
                <SectionHeading title="Public landing page" description="Share this URL with visitors to collect real events." />
                <Link className="rounded text-sm font-semibold text-electric-400 hover:underline" to={`/p/${experiment.slug}`}>
                  /p/{experiment.slug} →
                </Link>
              </Card>
            )}
          </div>
        )}
      </DataBoundary>
    </div>
  );
}
