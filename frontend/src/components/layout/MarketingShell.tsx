import { Link, Outlet } from 'react-router-dom';
import { Logo } from './AppShell';
import { Button } from '@/components/ui';

export function MarketingShell() {
  return (
    <div className="min-h-screen bg-navy-950">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-navy-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Logo />
          <nav aria-label="Marketing navigation" className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
            <a className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 hover:text-white" href="#features">Features</a>
            <a className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 hover:text-white" href="#dashboard">Dashboard</a>
            <a className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 hover:text-white" href="#pricing">Pricing</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm">Log in</Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get started <span aria-hidden="true">→</span></Button>
            </Link>
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="border-t border-white/[0.06] bg-navy-900/40 px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-slate-400">
              Landing-page experiments with honest analytics. Built for teams who want signal, not stories.
            </p>
          </div>
          <p className="text-xs text-slate-400">
            Flagsmith results are shown only when returned by the Flagsmith API. ConvertX events are labelled separately.
          </p>
        </div>
      </footer>
    </div>
  );
}
