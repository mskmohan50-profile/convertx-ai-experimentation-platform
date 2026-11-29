import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { PerformanceChart } from '@/components/charts';
import { Badge, Button, Card, SimulatedBadge } from '@/components/ui';
import type { ConvertXVariantMetric } from '@/types';

const demoVariants: ConvertXVariantMetric[] = [
  { key: 'control', visitors: 4820, conversions: 386, conversion_rate: 0.08 },
  { key: 'treatment', visitors: 4795, conversions: 498, conversion_rate: 0.104 },
];

const features = [
  {
    title: 'Build once, test everywhere',
    body: 'Compose a landing page, add variants, and ship a flag-backed experiment without wiring a separate stack.',
    icon: '◈',
  },
  {
    title: 'Flagsmith-native variants',
    body: 'Variant keys are created on the same multivariate flag used for exposures, so assignments stay attributable.',
    icon: '⚑',
  },
  {
    title: 'Analytics you can trust',
    body: 'Flagsmith results and ConvertX events live side by side, clearly separated. No invented Bayesian numbers.',
    icon: '◎',
  },
  {
    title: 'Deliberate rollouts',
    body: 'Winner management requires a typed confirmation before traffic is moved to a winning variant.',
    icon: '⛨',
  },
];

const plans = [
  {
    name: 'Launch',
    price: '$0',
    cadence: 'to start',
    description: 'Everything you need to run your first clearly-labelled experiment locally.',
    features: ['3 landing pages', '2 concurrent experiments', 'ConvertX event store', 'Seeded simulation mode'],
    cta: 'Start building',
    highlighted: false,
  },
  {
    name: 'Growth',
    price: '$49',
    cadence: 'per month',
    description: 'For teams turning experiments into a repeatable growth practice.',
    features: ['Unlimited pages', 'Flagsmith results panel', 'Winner rollout workflow', 'Priority support'],
    cta: 'Get started',
    highlighted: true,
  },
  {
    name: 'Scale',
    price: 'Custom',
    cadence: 'talk to us',
    description: 'Advanced governance and workspace controls for larger organisations.',
    features: ['Multiple workspaces', 'SSO-ready roles', 'Audit-friendly event history', 'Dedicated onboarding'],
    cta: 'Contact sales',
    highlighted: false,
  },
];

export function MarketingPage() {
  return (
    <div className="overflow-hidden">
      <section className="relative px-5 pb-20 pt-20 sm:px-8 sm:pt-28">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[140px]" aria-hidden="true" />
        <div className="pointer-events-none absolute right-0 top-40 h-[320px] w-[320px] rounded-full bg-electric-500/10 blur-[120px]" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mx-auto max-w-4xl text-center"
          >
            <Badge tone="violet" className="mb-6">Now with Flagsmith experiment support</Badge>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Stop guessing.
              <span className="block bg-gradient-to-r from-violet-300 via-white to-electric-400 bg-clip-text text-transparent">
                Start converting.
              </span>
            </h1>
            <p className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-slate-300">
              ConvertX turns a landing page into a measurable experiment — with real Flagsmith
              variant assignment, honest analytics, and rollouts that require intent.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link to="/register">
                <Button size="lg">Start free <span aria-hidden="true">→</span></Button>
              </Link>
              <Link to="/login">
                <Button size="lg" variant="secondary">Log in to your workspace</Button>
              </Link>
            </div>
            <p className="mt-5 text-xs text-slate-400">
              No credentials needed to explore the deterministic demo mode.
            </p>
          </motion.div>

          <motion.div
            id="dashboard"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12 }}
            className="mt-20"
          >
            <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Live dashboard preview</p>
              <SimulatedBadge />
            </div>
            <Card className="mx-auto max-w-5xl border-violet-400/20 p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
                <div>
                  <p className="text-sm font-semibold text-white">Signup lift experiment</p>
                  <p className="mt-1 text-xs text-slate-400">Illustrative preview · SIMULATED DATA</p>
                </div>
                <div className="flex gap-2">
                  <Badge tone="green">Running</Badge>
                  <SimulatedBadge />
                </div>
              </div>
              <div className="grid gap-6 pt-6 lg:grid-cols-[1.4fr_1fr]">
                <PerformanceChart variants={demoVariants} />
                <div className="space-y-3">
                  {[
                    ['Total visitors', '9,615'],
                    ['Conversions', '884'],
                    ['Treatment rate', '10.4%'],
                    ['Observed lift', '+30.0%'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                      <span className="text-xs uppercase tracking-wider text-slate-400">{label}</span>
                      <span className="text-lg font-semibold text-white">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </motion.div>
        </div>
      </section>

      <section id="features" className="border-y border-white/[0.06] bg-navy-900/40 px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Built for clarity</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Experiment infrastructure that stays honest</h2>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.35, delay: index * 0.06 }}
              >
                <Card className="h-full">
                  <span className="text-2xl text-violet-300" aria-hidden="true">{feature.icon}</span>
                  <h3 className="mt-4 text-base font-semibold text-white">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.body}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Pricing</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Start small. Scale when the signal is real.</h2>
            <p className="mt-4 text-sm text-slate-400">
              Native Flagsmith Experimentation requires a plan with A/B + MVT enabled and a connected warehouse.
            </p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.name} className={plan.highlighted ? 'border-violet-400/50 shadow-glow' : ''}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                  {plan.highlighted && <Badge tone="violet">Most popular</Badge>}
                </div>
                <p className="mt-5 text-4xl font-bold tracking-tight text-white">{plan.price}</p>
                <p className="mt-1 text-xs text-slate-400">{plan.cadence}</p>
                <p className="mt-5 text-sm leading-relaxed text-slate-300">{plan.description}</p>
                <ul className="mt-6 space-y-3 text-sm text-slate-300">
                  {plan.features.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-violet-300" aria-hidden="true">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
                <Link to="/register" className="mt-7 block">
                  <Button fullWidth variant={plan.highlighted ? 'primary' : 'secondary'}>{plan.cta}</Button>
                </Link>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8">
        <div className="mx-auto max-w-5xl rounded-3xl border border-violet-400/25 bg-gradient-to-r from-violet-600/20 to-electric-500/10 p-10 text-center sm:p-14">
          <h2 className="text-3xl font-bold tracking-tight text-white">Your next conversion win starts with one page.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300">
            Create a workspace, draft a landing page, and launch a flag-backed experiment in minutes.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-4">
            <Link to="/register"><Button size="lg">Create free workspace</Button></Link>
            <Link to="/login"><Button size="lg" variant="secondary">I already have an account</Button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
