import { Link } from 'react-router-dom';
import { PerformanceChart } from '@/components/charts';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataBoundary,
  EmptyState,
  PageHeader,
  SectionHeading,
  StatCard,
} from '@/components/ui';
import { apiGet } from '@/lib/api';
import { formatConversionRate, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { useApiResource } from '@/lib/useApiResource';
import type { AnalyticsResponse, Experiment, LandingPage } from '@/types';

interface DashboardData {
  experiments: Experiment[];
  pages: LandingPage[];
  analytics: AnalyticsResponse | null;
  analyticsExperiment: Experiment | null;
}

async function fetchDashboard(): Promise<DashboardData> {
  const [experiments, pages] = await Promise.all([
    apiGet<Experiment[]>('/experiments'),
    apiGet<LandingPage[]>('/pages'),
  ]);
  const focus = experiments.find((experiment) => experiment.status === 'running') ?? experiments[0] ?? null;
  let analytics: AnalyticsResponse | null = null;
  if (focus) {
    try {
      analytics = await apiGet<AnalyticsResponse>(`/experiments/${focus.id}/analytics?mode=real`);
    } catch {
      analytics = null;
    }
  }
  return { experiments, pages, analytics, analyticsExperiment: focus };
}

interface ActivityItem {
  id: string;
  title: string;
  detail: string;
  at?: string;
  tone: 'violet' | 'blue' | 'green';
}

function buildActivity(data: DashboardData): ActivityItem[] {
  const items: ActivityItem[] = [];
  data.experiments.forEach((experiment) => {
    if (experiment.started_at) {
      items.push({
        id: `exp-start-${experiment.id}`,
        title: `Experiment started: ${experiment.name}`,
        detail: experiment.flag_name ? `Flag: ${experiment.flag_name}` : 'Flag-backed experiment',
        at: experiment.started_at,
        tone: 'green',
      });
    }
    items.push({
      id: `exp-${experiment.id}`,
      title: `Experiment created: ${experiment.name}`,
      detail: experiment.status.replace(/^./, (char) => char.toUpperCase()),
      at: experiment.created_at,
      tone: 'violet',
    });
  });
  data.pages.forEach((page) => {
    items.push({
      id: `page-${page.id}`,
      title: `Landing page updated: ${page.name}`,
      detail: `/p/${page.slug}`,
      at: page.updated_at ?? page.created_at,
      tone: 'blue',
    });
  });
  return items
    .sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime())
    .slice(0, 6);
}

export function DashboardPage() {
  const resource = useApiResource<DashboardData>(fetchDashboard, [], {
    isEmpty: (data) => data.experiments.length === 0 && data.pages.length === 0,
  });

  return (
    <div>
      <PageHeader
        eyebrow="Workspace overview"
        title="Good to see you."
        description="A clear view of what is live, what is learning, and where the signal is."
        actions={
          <>
            <Link to="/pages/new"><Button variant="secondary">New landing page</Button></Link>
            <Link to="/experiments"><Button>New experiment</Button></Link>
          </>
        }
      />

      <DataBoundary
        state={resource}
        loadingLabel="Loading workspace overview…"
        emptyTitle="Your workspace is empty"
        emptyMessage="Create a landing page, then launch an experiment to start collecting real signal."
        emptyAction={<Link to="/pages/new"><Button>Create your first page</Button></Link>}
      >
        {(data) => {
          const variants = data.analytics?.convertx.variants ?? [];
          const visitors = variants.reduce((total, variant) => total + (variant.visitors ?? 0), 0);
          const conversions = variants.reduce((total, variant) => total + (variant.conversions ?? 0), 0);
          const rate = visitors > 0 ? conversions / visitors : null;
          const active = data.experiments.filter((experiment) => experiment.status === 'running').length;
          const flagsmithWinner = data.analytics?.flagsmith.statistics?.winner;
          const activity = buildActivity(data);

          return (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Total experiments" value={formatNumber(data.experiments.length)} icon="◈" />
                <StatCard label="Active now" value={formatNumber(active)} icon="⚡" accent="blue" />
                <StatCard label="Visitors observed" value={formatNumber(visitors)} icon="◎" accent="green" />
                <StatCard label="Conversion rate" value={formatConversionRate(rate)} icon="↗" />
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
                <Card>
                  <SectionHeading
                    title="Performance by variant"
                    description="ConvertX event store (not Flagsmith results)"
                    action={data.analyticsExperiment && <Badge tone="blue">{data.analyticsExperiment.name}</Badge>}
                  />
                  {variants.length > 0 ? (
                    <PerformanceChart variants={variants} />
                  ) : (
                    <EmptyState
                      title="No real events yet"
                      message="Assign visitors to a running experiment to see variant performance here."
                      action={<Link to="/experiments"><Button size="sm" variant="secondary">View experiments</Button></Link>}
                    />
                  )}
                </Card>

                <Card>
                  <SectionHeading title="Winning variants" description="Flagsmith API only" />
                  {flagsmithWinner ? (
                    <div className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-4">
                      <p className="text-xs uppercase tracking-wider text-violet-200">Flagsmith winner</p>
                      <p className="mt-2 text-2xl font-bold text-white">{flagsmithWinner}</p>
                    </div>
                  ) : (
                    <Alert tone="violet" title="No winner returned">
                      Flagsmith has not returned a winner yet. Win probability and lift are hidden instead of
                      being estimated locally.
                    </Alert>
                  )}
                  <div className="mt-5 space-y-2 text-sm">
                    <div className="flex justify-between border-b border-white/[0.06] pb-2">
                      <span className="text-slate-400">Flagsmith results</span>
                      <span className={data.analytics?.flagsmith.available ? 'text-emerald-300' : 'text-slate-300'}>
                        {data.analytics?.flagsmith.available ? 'Available' : 'Pending'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">As of</span>
                      <span className="text-slate-200">{formatDateTime(data.analytics?.flagsmith.as_of ?? undefined)}</span>
                    </div>
                  </div>
                  {data.analytics?.flagsmith.dashboard_url ? (
                    <a
                      className="mt-5 inline-block rounded text-sm font-semibold text-electric-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-electric-400"
                      href={data.analytics.flagsmith.dashboard_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Flagsmith dashboard ↗
                    </a>
                  ) : (
                    <Link className="mt-5 inline-block rounded text-sm font-semibold text-electric-400 hover:underline" to="/experiments">
                      View experiments to connect your dashboard →
                    </Link>
                  )}
                </Card>
              </div>

              <Card>
                <SectionHeading title="Recent activity" description="Newest workspace events first" />
                {activity.length === 0 ? (
                  <EmptyState title="No activity yet" message="Creating pages and experiments will populate this timeline." />
                ) : (
                  <ol className="relative space-y-4 border-l border-white/10 pl-6">
                    {activity.map((item) => (
                      <li key={item.id} className="relative">
                        <span className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full bg-violet-400 ring-4 ring-violet-500/15" aria-hidden="true" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium text-white">{item.title}</p>
                          <span className="text-xs text-slate-400">{formatDate(item.at)}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          );
        }}
      </DataBoundary>
    </div>
  );
}
