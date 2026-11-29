import { motion } from 'framer-motion';
import { Button } from '@/components/ui';
import { resolveImageUrl } from '@/lib/api';
import { cx } from '@/lib/format';
import { DEFAULT_LANDING_PAGE_THEME, type LandingPageTheme, type PublicExperimentVariant } from '@/types';

export function PagePreview({
  variant,
  theme: themeProp,
  onCtaClick,
  onImageClick,
  showBadge = false,
  badge,
  className,
}: {
  variant: Pick<PublicExperimentVariant, 'headline' | 'description' | 'cta_text' | 'image_url'>;
  theme?: LandingPageTheme;
  onCtaClick?: () => void;
  onImageClick?: () => void;
  showBadge?: boolean;
  badge?: string;
  className?: string;
}) {
  const theme = { ...DEFAULT_LANDING_PAGE_THEME, ...themeProp };
  const centered = theme.layout === 'centered';
  const fontFamily = theme.font_family === 'geist'
    ? '"Geist", "Inter", ui-sans-serif, system-ui, sans-serif'
    : '"Inter", "Geist", ui-sans-serif, system-ui, sans-serif';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      style={{
        backgroundColor: theme.background_color,
        backgroundImage: 'none',
        color: theme.text_color,
        fontFamily,
      }}
      className={cx(
        'relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl"
        style={{ backgroundColor: theme.accent_color }}
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full opacity-10 blur-3xl"
        style={{ backgroundColor: theme.accent_secondary_color }}
      />
      <div
        className={cx(
          'relative grid gap-10 p-8 sm:p-12',
          centered ? 'text-center' : 'lg:grid-cols-2 lg:items-center lg:p-16',
        )}
      >
        <div className={centered ? 'mx-auto max-w-2xl' : undefined}>
          {showBadge && badge && (
            <span
              className="mb-5 inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider"
              style={{
                borderColor: theme.accent_color,
                backgroundColor: `${theme.accent_color}26`,
                color: theme.text_color,
              }}
            >
              {badge}
            </span>
          )}
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-5xl" style={{ color: theme.text_color }}>
            {variant.headline || 'Your headline goes here'}
          </h1>
          <p
            className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg"
            style={{ color: theme.text_color, opacity: 0.72 }}
          >
            {variant.description || 'Add a description to tell visitors why this matters.'}
          </p>
          <div className={cx('mt-8 flex flex-wrap items-center gap-4', centered && 'justify-center')}>
            <Button
              size="lg"
              onClick={onCtaClick}
              style={{
                backgroundImage: `linear-gradient(90deg, ${theme.accent_color}, ${theme.accent_secondary_color})`,
                boxShadow: `0 10px 35px -12px ${theme.accent_color}`,
              }}
            >
              {variant.cta_text || 'Get started'}
            </Button>
            <span className="text-xs" style={{ color: theme.text_color, opacity: 0.6 }}>
              No credit card required · 2-minute setup
            </span>
          </div>
        </div>
        <div
          data-testid="hero-visual"
          className={cx(
            'relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 bg-navy-950/60',
            centered && 'mx-auto w-full max-w-xl',
            !centered && theme.image_position === 'left' && 'lg:order-first',
            onImageClick && 'group cursor-pointer',
          )}
          onClick={onImageClick}
          role={onImageClick ? 'button' : undefined}
          tabIndex={onImageClick ? 0 : undefined}
          onKeyDown={(event) => {
            if (!onImageClick) return;
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onImageClick();
            }
          }}
          aria-label={onImageClick ? 'Change hero image' : undefined}
        >
          {variant.image_url ? (
            <img
              src={resolveImageUrl(variant.image_url)}
              alt={variant.headline || 'Landing page image'}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="100%" height="100%" fill="%23111b2e"/><text x="50%" y="50%" fill="%2394a3b8" dominant-baseline="middle" text-anchor="middle" font-size="28">Image unavailable</text></svg>';
              }}
            />
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-3 text-center"
              style={{ color: theme.text_color, opacity: 0.6 }}
            >
              <span className="text-4xl" aria-hidden="true">✦</span>
              <p className="max-w-xs text-sm">Visual preview · click to choose a real image</p>
            </div>
          )}
          {onImageClick && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/35">
              <span className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
                {variant.image_url ? 'Replace image' : 'Choose image'}
              </span>
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
