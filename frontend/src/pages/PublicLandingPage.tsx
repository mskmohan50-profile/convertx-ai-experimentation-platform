import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlagsmithProvider, useExperiment, useFlagsmith, useFlagsmithLoading } from '@flagsmith/flagsmith/react';
import { useParams } from 'react-router-dom';
import { PagePreview } from '@/components/pages/PagePreview';
import { Alert, Badge, Button, DataBoundary, LoadingState } from '@/components/ui';
import { apiGet } from '@/lib/api';
import {
  createIdempotencyKey,
  postExperimentEventQuietly,
  type ExperimentEventName,
} from '@/lib/events';
import {
  createPublicFlagsmithInstance,
  flagsmithInitOptions,
  getVariantKey,
  isFlagsmithMockMode,
} from '@/lib/flagsmith';
import { assignmentBucket, selectMockVariant } from '@/lib/mockAssignment';
import { getVisitorId } from '@/lib/visitor';
import { useApiResource } from '@/lib/useApiResource';
import type { LandingPageTheme, PublicExperiment, PublicExperimentVariant } from '@/types';

type TrackEvent = (name: ExperimentEventName, metadata?: Record<string, unknown>) => void;

function VariantExperience({
  variant,
  variantKey,
  track,
  mockMode,
  flagName,
  bucket,
  theme,
}: {
  variant: PublicExperimentVariant;
  variantKey: string;
  track: TrackEvent;
  mockMode: boolean;
  flagName: string;
  bucket?: number;
  theme?: LandingPageTheme;
}) {
  const pageViewTracked = useRef<string | null>(null);
  const [signupStarted, setSignupStarted] = useState(false);
  const [signupCompleted, setSignupCompleted] = useState(false);

  useEffect(() => {
    if (pageViewTracked.current === variantKey) return;
    pageViewTracked.current = variantKey;
    track('page_view', { source: mockMode ? 'convertx-mock' : 'flagsmith-sdk' });
  }, [track, variantKey, mockMode]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={mockMode ? 'amber' : 'green'}>
            {mockMode ? 'Demo assignment · no Flagsmith credentials' : 'Flagsmith variant assignment'}
          </Badge>
          <span className="text-xs text-slate-400">
            Variant <code className="rounded bg-white/[0.08] px-1.5 py-0.5 text-violet-200">{variantKey}</code>
            {typeof bucket === 'number' && ` · deterministic bucket ${bucket}`}
          </span>
        </div>
        <span className="text-xs text-slate-400">
          Flag: <code className="text-slate-300">{flagName}</code>
        </span>
      </div>

      <PagePreview
        variant={variant}
        theme={theme}
        showBadge
        badge={mockMode ? 'Demo variant' : 'Live experiment'}
        onCtaClick={() => {
          track('cta_clicked', { position: 'hero' });
          setSignupStarted(true);
          track('signup_started', { position: 'hero' });
        }}
      />

      <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
        <span className="text-sm text-slate-300">Event instrumentation demo</span>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => track('pricing_clicked', { position: 'demo-bar' })}
        >
          Track pricing click
        </Button>
        {signupStarted && !signupCompleted && (
          <Button
            size="sm"
            onClick={() => {
              track('signup_completed', { position: 'demo-bar' });
              setSignupCompleted(true);
            }}
          >
            Complete signup
          </Button>
        )}
        {signupCompleted && <Badge tone="green">signup_completed recorded</Badge>}
        <span className="ml-auto text-xs text-slate-400">
          Events go to Flagsmith (when configured) and the idempotent ConvertX event store.
        </span>
      </div>
    </div>
  );
}

function MockExperiment({
  data,
  visitorKey,
}: {
  data: PublicExperiment;
  visitorKey: string;
}) {
  const bucket = assignmentBucket(visitorKey, data.flag_name);
  const variant = selectMockVariant(data.variants, visitorKey, data.flag_name);
  const variantKey = variant?.key ?? 'control';

  const track = useCallback<TrackEvent>(
    (name, metadata = {}) => {
      postExperimentEventQuietly({
        experiment_id: data.experiment_id ?? slugToId(data.flag_name),
        visitor_key: visitorKey,
        event_name: name,
        variant_key: variantKey,
        idempotency_key: createIdempotencyKey(visitorKey, name, variantKey, {
          stable: name === 'page_view',
          scope: data.flag_name,
        }),
        metadata: { ...metadata, flag_name: data.flag_name, mode: 'mock' },
      });
    },
    [data.experiment_id, data.flag_name, variantKey, visitorKey],
  );

  if (!variant) {
    return <Alert tone="red" title="No variants configured">This experiment has no variants to display.</Alert>;
  }

  return (
    <VariantExperience
      variant={variant}
      variantKey={variantKey}
      track={track}
      mockMode
      flagName={data.flag_name}
      bucket={bucket}
      theme={data.theme}
    />
  );
}

function slugToId(flagName: string): string {
  return `mock:${flagName}`;
}

function RealExperiment({
  data,
  visitorKey,
}: {
  data: PublicExperiment;
  visitorKey: string;
}) {
  const instance = useMemo(() => createPublicFlagsmithInstance(), []);
  const [flagError, setFlagError] = useState<string | null>(null);
  const options = useMemo(
    () =>
      flagsmithInitOptions(
        visitorKey,
        {
          experiment_id: String(data.experiment_id ?? ''),
          landing_page_id: String(data.page_id ?? ''),
        },
        {
          onError: () => setFlagError('Flagsmith could not be reached. Showing the control variant.'),
        },
      ),
    [data.experiment_id, data.page_id, visitorKey],
  );

  return (
    <FlagsmithProvider flagsmith={instance} options={options}>
      <RealVariantRenderer data={data} visitorKey={visitorKey} flagError={flagError} />
    </FlagsmithProvider>
  );
}

function RealVariantRenderer({
  data,
  visitorKey,
  flagError,
}: {
  data: PublicExperiment;
  visitorKey: string;
  flagError: string | null;
}) {
  const flagsmith = useFlagsmith();
  const loading = useFlagsmithLoading();
  // Evaluated at the exact point the variant is displayed; this records exposure.
  const feature = useExperiment(data.flag_name);
  const identified = useRef(false);
  const exposureFallback = useRef(false);
  const [identifiedKey, setIdentifiedKey] = useState(visitorKey);

  useEffect(() => {
    if (identified.current) return;
    identified.current = true;
    void (async () => {
      try {
        await flagsmith.identify(visitorKey, {
          experiment_id: String(data.experiment_id ?? ''),
          landing_page_id: String(data.page_id ?? ''),
        });
      } catch {
        // Assignment still works with the identity supplied at init.
      } finally {
        setIdentifiedKey(visitorKey);
      }
    })();
  }, [data.experiment_id, data.page_id, flagsmith, visitorKey]);

  useEffect(() => {
    if (loading?.isFetching || feature || exposureFallback.current) return;
    exposureFallback.current = true;
    // Documented fallback when the hook has no loaded flag yet.
    flagsmith.getExperimentFlag(data.flag_name);
  }, [data.flag_name, feature, flagsmith, loading?.isFetching]);

  useEffect(() => {
    const flush = () => {
      void flagsmith.flushEvents();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flagsmith]);

  const rawVariantKey = getVariantKey(feature);
  const matched = data.variants.find((variant) => variant.key === rawVariantKey);
  const variant = matched ?? data.variants[0];
  const variantKey = variant?.key ?? 'control';

  const track = useCallback<TrackEvent>(
    (name, metadata = {}) => {
      flagsmith.trackEvent(name, {
        metadata: { ...metadata, flag_name: data.flag_name, visitor_key: identifiedKey },
      });
      postExperimentEventQuietly({
        experiment_id: data.experiment_id ?? slugToId(data.flag_name),
        visitor_key: visitorKey,
        event_name: name,
        variant_key: variantKey,
        idempotency_key: createIdempotencyKey(visitorKey, name, variantKey, {
          stable: name === 'page_view',
          scope: data.flag_name,
        }),
        metadata: { ...metadata, flag_name: data.flag_name, source: 'flagsmith-sdk' },
      });
    },
    [data.experiment_id, data.flag_name, flagsmith, identifiedKey, variantKey, visitorKey],
  );

  const ready = Boolean(variant) && (!loading || !loading.isFetching || Boolean(feature));

  if (flagError) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <Alert tone="amber" title="Flagsmith unavailable">{flagError}</Alert>
      </div>
    );
  }

  if (!ready) return <LoadingState label="Assigning your variant…" />;

  return (
    <VariantExperience
      variant={variant}
      variantKey={variantKey}
      track={track}
      mockMode={false}
      flagName={data.flag_name}
      theme={data.theme}
    />
  );
}

export function PublicLandingPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const mockMode = isFlagsmithMockMode();
  const visitorOverride = mockMode ? new URLSearchParams(window.location.search).get('visitor') : null;
  const visitorKey = useMemo(() => getVisitorId(visitorOverride), [visitorOverride]);
  const resource = useApiResource<PublicExperiment>(
    () => apiGet<PublicExperiment>(`/public/experiments/${slug}`),
    [slug],
  );

  return (
    <div className="min-h-screen bg-navy-950">
      <header className="border-b border-white/[0.06] bg-navy-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <span className="flex items-center gap-2 text-sm font-bold tracking-tight text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-electric-500 text-xs" aria-hidden="true">C</span>
            ConvertX
          </span>
          <Badge tone={mockMode ? 'amber' : 'blue'}>{mockMode ? 'Demo mode' : 'Live experiment'}</Badge>
        </div>
      </header>

      <DataBoundary
        state={resource}
        loadingLabel="Loading landing page…"
        emptyTitle="Landing page unavailable"
        emptyMessage="This experiment slug does not exist or has no published variants."
      >
        {(data) =>
          mockMode ? (
            <MockExperiment data={data} visitorKey={visitorKey} />
          ) : (
            <RealExperiment data={data} visitorKey={visitorKey} />
          )
        }
      </DataBoundary>
    </div>
  );
}
