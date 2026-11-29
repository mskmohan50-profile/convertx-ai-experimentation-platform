import { AnimatePresence, motion } from 'framer-motion';
import {
  useId,
  useEffect,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from '@/lib/format';
import type { ResourceState } from '@/lib/useApiResource';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-violet-600 to-electric-500 text-white shadow-[0_10px_35px_-12px_rgba(139,92,246,0.9)] hover:from-violet-500 hover:to-electric-400',
  secondary: 'border border-white/15 bg-white/[0.06] text-white hover:border-violet-400/60 hover:bg-white/10',
  ghost: 'text-slate-200 hover:bg-white/10 hover:text-white',
  danger: 'border border-red-400/40 bg-red-500/10 text-red-200 hover:bg-red-500/20',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-11 px-5 text-sm',
  lg: 'h-[3.25rem] px-7 text-base',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition-all duration-200',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400',
        'disabled:cursor-not-allowed disabled:opacity-50',
        buttonVariants[variant],
        buttonSizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cx(
        'inline-block animate-spin rounded-full border-2 border-white/25 border-t-violet-400',
        className ?? 'h-5 w-5',
      )}
    />
  );
}

type BadgeTone = 'violet' | 'blue' | 'green' | 'amber' | 'red' | 'neutral';
const badgeTones: Record<BadgeTone, string> = {
  violet: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
  blue: 'border-electric-400/40 bg-electric-500/15 text-sky-200',
  green: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  amber: 'border-amber-400/50 bg-amber-400/15 text-amber-100',
  red: 'border-red-400/50 bg-red-500/15 text-red-200',
  neutral: 'border-white/15 bg-white/[0.06] text-slate-200',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SimulatedBadge({ className }: { className?: string }) {
  return (
    <Badge tone="amber" className={className}>
      <span aria-hidden="true">⚠</span> SIMULATED DATA
    </Badge>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'rounded-2xl border border-white/10 bg-navy-850/80 p-6 shadow-panel backdrop-blur-xl',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function GlassPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] shadow-glow backdrop-blur-2xl',
        className,
      )}
    >
      {children}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

export function Input({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const generated = useId();
  const inputId = id ?? generated;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={cx(error && errorId, hint && hintId) || undefined}
        className={cx(
          'h-11 w-full rounded-xl border border-white/[0.12] bg-navy-950/70 px-3.5 text-sm text-white placeholder:text-slate-400',
          'transition-colors focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40',
          error && 'border-red-400/70 focus:border-red-400 focus:ring-red-500/30',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-slate-400">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function Textarea({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <textarea
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={cx(
          'min-h-[110px] w-full rounded-xl border border-white/[0.12] bg-navy-950/70 px-3.5 py-3 text-sm text-white placeholder:text-slate-400',
          'transition-colors focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40',
          error && 'border-red-400/70',
          className,
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  hint,
  error,
  className,
  id,
  children,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <select
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={cx(
          'h-11 w-full rounded-xl border border-white/[0.12] bg-navy-950/70 px-3.5 text-sm text-white',
          'transition-colors focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40',
          error && 'border-red-400/70',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse rounded-lg bg-white/[0.08]', className)} />;
}

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4" data-testid="loading-state">
      <div className="flex items-center gap-3 text-sm text-slate-300">
        <Spinner className="h-4 w-4" />
        {label}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}

export function EmptyState({
  title = 'Nothing here yet',
  message = 'Create your first item to get started.',
  action,
}: {
  title?: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center" data-testid="empty-state">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-2xl" aria-hidden="true">
        ✦
      </div>
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">{message}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = 'We could not load this view',
}: {
  error: { message?: string } | null;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/[0.07] px-6 py-10 text-center" data-testid="error-state">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/15 text-xl" aria-hidden="true">
        !
      </div>
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm text-red-100/80">{error?.message || 'An unexpected error occurred.'}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function RateLimitState({
  retryAfter,
  onRetry,
}: {
  retryAfter: number | null;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] px-6 py-10 text-center" data-testid="rate-limit-state">
      <Badge tone="amber">429 · Rate limited</Badge>
      <h3 className="mt-4 text-lg font-semibold text-white">Too many requests</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm text-amber-100/80">
        {retryAfter
          ? `Please wait about ${Math.ceil(retryAfter)} second${Math.ceil(retryAfter) === 1 ? '' : 's'} before trying again.`
          : 'Please wait a moment before trying again.'}
      </p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          Retry now
        </Button>
      )}
    </div>
  );
}

export function DataBoundary<T>({
  state,
  children,
  emptyTitle,
  emptyMessage,
  emptyAction,
  loadingLabel,
}: {
  state: Pick<ResourceState<T>, 'status' | 'data' | 'error' | 'retryAfter' | 'reload'>;
  children: (data: T) => ReactNode;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: ReactNode;
  loadingLabel?: string;
}) {
  if (state.status === 'loading') return <LoadingState label={loadingLabel} />;
  if (state.status === 'rate-limited') {
    return <RateLimitState retryAfter={state.retryAfter} onRetry={state.reload} />;
  }
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.status === 'empty' || state.data === null) {
    return <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />;
  }
  return <>{children(state.data)}</>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">{eyebrow}</p>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  icon,
  accent = 'violet',
}: {
  label: string;
  value: string;
  delta?: string;
  icon?: ReactNode;
  accent?: 'violet' | 'blue' | 'green';
}) {
  const accents = {
    violet: 'from-violet-500/20 to-transparent text-violet-300',
    blue: 'from-electric-500/20 to-transparent text-sky-300',
    green: 'from-emerald-500/20 to-transparent text-emerald-300',
  };
  return (
    <Card className="relative overflow-hidden">
      <div className={cx('absolute inset-0 bg-gradient-to-br opacity-70', accents[accent])} aria-hidden="true" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">{label}</p>
          {icon && <span className="text-xl" aria-hidden="true">{icon}</span>}
        </div>
        <p className="mt-4 text-3xl font-bold tracking-tight text-white">{value}</p>
        {delta && <p className="mt-2 text-xs font-medium text-emerald-300">{delta}</p>}
      </div>
    </Card>
  );
}

export function Alert({
  tone = 'violet',
  title,
  children,
}: {
  tone?: 'violet' | 'amber' | 'red' | 'green';
  title?: string;
  children: ReactNode;
}) {
  const tones = {
    violet: 'border-violet-400/30 bg-violet-500/10 text-violet-100',
    amber: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
    red: 'border-red-400/30 bg-red-500/10 text-red-100',
    green: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100',
  };
  return (
    <div
      role={tone === 'red' || tone === 'amber' ? 'alert' : 'status'}
      className={cx('rounded-xl border px-4 py-3 text-sm', tones[tone])}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div className={cx(title && 'mt-1')}>{children}</div>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl border border-white/10 bg-navy-950/60 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cx(
            'rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
            value === option.value ? 'bg-violet-600 text-white shadow' : 'text-slate-300 hover:bg-white/10 hover:text-white',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            className={cx(
              'w-full max-w-lg rounded-2xl border border-white/[0.12] bg-navy-850 p-6 shadow-panel',
              className,
            )}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold text-white">{title}</h2>
              <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close dialog">
                ✕
              </Button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
