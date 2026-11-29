import { useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Input, SectionHeading, SimulatedBadge } from '@/components/ui';
import { FlagsmithVariantChart, PerformanceChart, TimelineChart } from '@/components/charts';
import { formatConversionRate, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import type { AnalyticsResponse, FlagsmithResults } from '@/types';

export interface WinnerOption {
  id: string;
  label: string;
}

export function WinnerConfirmation({
  options,
  onConfirm,
  disabled = false,
  rollingOut = false,
  reason,
}: {
  options: WinnerOption[];
  onConfirm: (winnerVariantId: string) => Promise<void>;
  disabled?: boolean;
  rollingOut?: boolean;
  reason?: string;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const typedCorrectly = confirmation.trim().toUpperCase() === 'ROLL OUT';
  const isBusy = busy || rollingOut;
  const canSubmit = Boolean(selectedId) && typedCorrectly && !disabled && !isBusy;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(selectedId);
      setConfirmation('');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Rollout failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-violet-400/20">
      <SectionHeading
        title="Declare a winner"
        description="A rollout changes live traffic. It requires an explicit typed confirmation."
      />
      {disabled ? (
        <Alert tone="amber" title="Rollout unavailable">
          {reason ?? 'A winner can only be rolled out from real Flagsmith results.'}
        </Alert>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-200">Winning variant</legend>
            <div className="flex flex-wrap gap-3">
              {options.map((option) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-violet-400 ${
                    selectedId === option.id
                      ? 'border-violet-400/60 bg-violet-500/15 text-white'
                      : 'border-white/[0.12] bg-white/[0.03] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <input
                    type="radio"
                    name="winner-variant"
                    value={option.id}
                    checked={selectedId === option.id}
                    onChange={() => setSelectedId(option.id)}
                    className="h-4 w-4 accent-violet-500"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Input
            label="Type ROLL OUT to confirm"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="ROLL OUT"
            autoComplete="off"
            hint="This action cannot be undone from the experiment manager."
          />
          {error && (
            <Alert tone="red" title="Rollout failed">
              {error}
            </Alert>
          )}
          <Button type="submit" variant="danger" disabled={!canSubmit} loading={isBusy}>
            Roll out selected variant
          </Button>
        </form>
      )}
    </Card>
  );
}

function FlagsmithResultsPanel({
  results,
  simulated,
}: {
  results: FlagsmithResults;
  simulated: boolean;
}) {
  const statistics = results.statistics ?? null;
  const hasChanceToWin = typeof statistics?.chance_to_win === 'number' && Number.isFinite(statistics.chance_to_win);
  const hasLift = typeof statistics?.lift === 'number' && Number.isFinite(statistics.lift);
  const hasWinner = typeof statistics?.winner === 'string' && statistics.winner.length > 0;
  const hasStatistics = hasChanceToWin || hasLift || hasWinner;
  const variants = (results.variants ?? []).map((variant) => ({
    key: variant.key ?? variant.name ?? 'variant',
    evaluations: variant.evaluations ?? null,
    conversions: variant.conversions ?? null,
    rate:
      variant.conversion_rate === null || variant.conversion_rate === undefined
        ? null
        : Math.abs(variant.conversion_rate) <= 1
          ? Number((variant.conversion_rate * 100).toFixed(1))
          : Number(variant.conversion_rate.toFixed(1)),
  }));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-white">Flagsmith API results</h3>
          <p className="mt-1 text-xs text-slate-400">
            {results.source ? `Source: ${results.source}` : 'Source: Flagsmith results API'}
            {results.as_of ? ` · as of ${formatDateTime(results.as_of)}` : ''}
          </p>
        </div>
        {simulated && <SimulatedBadge />}
        {results.available && <Badge tone="green">Available</Badge>}
      </div>

      {!results.available ? (
        <div className="mt-5">
          <Alert tone="violet" title="Results are not available yet">
            Flagsmith has not published computed results for this experiment. This may be because
            Experimentation is not enabled, the warehouse is still connecting, or results are pending.
          </Alert>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {hasStatistics ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {hasChanceToWin && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-xs uppercase tracking-wider text-slate-400">Win probability</p>
                  <p className="mt-2 text-2xl font-bold text-violet-200">
                    {formatConversionRate(statistics!.chance_to_win)}
                  </p>
                </div>
              )}
              {hasLift && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-xs uppercase tracking-wider text-slate-400">Lift</p>
                  <p className="mt-2 text-2xl font-bold text-sky-200">
                    {formatConversionRate(statistics!.lift)}
                  </p>
                </div>
              )}
              {hasWinner && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-xs uppercase tracking-wider text-slate-400">Flagsmith winner</p>
                  <p className="mt-2 truncate text-xl font-bold text-white">{statistics!.winner}</p>
                </div>
              )}
            </div>
          ) : (
            <Alert tone="amber" title="Bayesian statistics are pending">
              Win probability and lift are hidden until the Flagsmith API returns them. No local values
              are calculated or relabelled as Flagsmith results.
            </Alert>
          )}

          {variants.length > 0 && (
            <div>
              <h4 className="mb-3 text-sm font-semibold text-slate-200">Flagsmith-reported variants</h4>
              <FlagsmithVariantChart variants={variants} />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Variant</th>
                      <th className="py-2 pr-4">Evaluations</th>
                      <th className="py-2 pr-4">Conversions</th>
                      <th className="py-2">Conversion %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-slate-200">
                    {variants.map((variant) => (
                      <tr key={variant.key}>
                        <td className="py-2.5 pr-4 font-medium">{variant.key}</td>
                        <td className="py-2.5 pr-4">{formatNumber(variant.evaluations)}</td>
                        <td className="py-2.5 pr-4">{formatNumber(variant.conversions)}</td>
                        <td className="py-2.5">{formatConversionRate(variant.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {statistics?.recommendation && (
            <Alert tone="violet" title="Flagsmith recommendation">
              {statistics.recommendation}
            </Alert>
          )}
        </div>
      )}

      {results.dashboard_url ? (
        <a
          href={results.dashboard_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex rounded-lg text-sm font-semibold text-electric-400 underline decoration-electric-400/40 underline-offset-4 hover:text-electric-400/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-electric-400"
        >
          Open results in Flagsmith dashboard ↗
        </a>
      ) : (
        <p className="mt-6 text-xs text-slate-400">
          Results are also available in your Flagsmith dashboard once Experimentation is enabled.
        </p>
      )}
    </Card>
  );
}

export function AnalyticsView({
  data,
  mode,
  onRollout,
  rollingOut = false,
}: {
  data: AnalyticsResponse;
  mode: 'real' | 'simulated';
  onRollout: (winnerVariantId: string) => Promise<void>;
  rollingOut?: boolean;
}) {
  const simulated = data.simulated || mode === 'simulated';
  const winnerOptions: WinnerOption[] = (data.flagsmith.variants ?? [])
    .map((variant) => ({
      id: String(variant.id ?? variant.variant_id ?? variant.key ?? ''),
      label: variant.key ?? variant.name ?? 'Variant',
    }))
    .filter((option) => option.id.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={simulated ? 'amber' : 'blue'}>
          {simulated ? 'Simulation mode' : 'Real event mode'}
        </Badge>
        {simulated && (
          <SimulatedBadge className="text-sm" />
        )}
        <span className="text-xs text-slate-400">
          {simulated
            ? 'Simulated traffic is generated from a fixed seed. It is never merged with real results.'
            : `Real events · ${formatDate(data.flagsmith.as_of ?? undefined)}`}
        </span>
      </div>

      {simulated && (
        <Alert tone="amber" title="SIMULATED DATA — not a real experiment outcome">
          Every chart and table below is generated from seeded simulated traffic. Do not use these
          figures to make a live rollout decision.
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-white">ConvertX event store (not Flagsmith results)</h3>
              <p className="mt-1 text-xs text-slate-400">
                Attested conversion events recorded by ConvertX Postgres.
              </p>
            </div>
            {simulated && <SimulatedBadge />}
          </div>
          <div className="mt-6">
            <PerformanceChart variants={data.convertx.variants} />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Variant</th>
                  <th className="py-2 pr-4">Visitors</th>
                  <th className="py-2 pr-4">Conversions</th>
                  <th className="py-2">Conversion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-slate-200">
                {data.convertx.variants.map((variant) => (
                  <tr key={variant.key}>
                    <td className="py-2.5 pr-4 font-medium">{variant.key}</td>
                    <td className="py-2.5 pr-4">{formatNumber(variant.visitors)}</td>
                    <td className="py-2.5 pr-4">{formatNumber(variant.conversions)}</td>
                    <td className="py-2.5">{formatConversionRate(variant.conversion_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <FlagsmithResultsPanel results={data.flagsmith} simulated={simulated} />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-white">Timeline</h3>
            <p className="mt-1 text-xs text-slate-400">
              ConvertX event store (not Flagsmith results)
            </p>
          </div>
          {simulated && <SimulatedBadge />}
        </div>
        <div className="mt-6">
          <TimelineChart points={data.convertx.timeline} />
        </div>
      </Card>

      <WinnerConfirmation
        options={winnerOptions}
        onConfirm={onRollout}
        rollingOut={rollingOut}
        disabled={simulated || winnerOptions.length === 0}
        reason={
          simulated
            ? 'Simulated data must never trigger a live rollout. Switch to real event mode first.'
            : 'No winning variants were returned by the Flagsmith results API. Open the dashboard to roll out a winner.'
        }
      />
    </div>
  );
}
