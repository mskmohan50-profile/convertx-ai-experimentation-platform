import { motion } from 'framer-motion';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { cx, initials } from '@/lib/format';
import { Badge, Button } from '@/components/ui';

const navigation = [
  { to: '/dashboard', label: 'Overview', icon: '◫' },
  { to: '/pages', label: 'Landing pages', icon: '▤' },
  { to: '/experiments', label: 'Experiments', icon: '◈' },
  { to: '/settings', label: 'Workspace', icon: '⚙' },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <NavLink to="/" className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-electric-500 text-base font-black text-white shadow-glow" aria-hidden="true">
        C
      </span>
      {!compact && <span className="text-lg font-bold tracking-tight text-white">ConvertX</span>}
    </NavLink>
  );
}

export function AppShell() {
  const { user, workspace, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="min-h-screen bg-navy-950">
      <div className="mx-auto flex min-h-screen w-full max-w-[1600px]">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-navy-900/60 px-5 py-6 lg:flex">
          <Logo />
          <div className="mt-8 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Workspace</p>
            <p className="truncate text-sm font-semibold text-white">{workspace?.name || 'Personal workspace'}</p>
          </div>
          <nav aria-label="Main navigation" className="mt-8 flex-1 space-y-1">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
                    isActive
                      ? 'bg-violet-500/15 text-white ring-1 ring-inset ring-violet-400/25'
                      : 'text-slate-400 hover:bg-white/[0.06] hover:text-white',
                  )
                }
              >
                <span aria-hidden="true" className="w-5 text-center text-base">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-electric-500 text-xs font-bold text-white">
                {initials(user?.full_name, user?.email ?? 'user@example.com')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{user?.full_name || 'Member'}</p>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              className="mt-3"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              Sign out
            </Button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-navy-950/85 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
              <div className="flex items-center gap-3 lg:hidden">
                <Logo compact />
                <span className="text-sm font-semibold text-white">ConvertX</span>
              </div>
              <div className="hidden lg:block">
                <p className="text-xs uppercase tracking-widest text-slate-400">ConvertX / Workspace</p>
                <p className="text-sm font-semibold text-white">
                  {navigation.find((item) => location.pathname.startsWith(item.to))?.label || 'Overview'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone="green">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" /> All systems live
                </Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                >
                  Sign out
                </Button>
              </div>
            </div>
            <nav aria-label="Mobile navigation" className="flex gap-1 overflow-x-auto border-t border-white/[0.05] px-4 py-2 lg:hidden">
              {navigation.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      'whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold',
                      isActive ? 'bg-violet-500/20 text-white' : 'text-slate-400 hover:text-white',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </header>
          <motion.main
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10"
          >
            <Outlet />
          </motion.main>
        </div>
      </div>
    </div>
  );
}
