import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './AppShell';
import { GlassPanel } from '@/components/ui';

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-5 py-12">
      <div className="pointer-events-none absolute left-1/2 top-[-180px] h-[520px] w-[720px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[130px]" aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative w-full max-w-md"
      >
        <div className="mb-8 text-center"><Logo /></div>
        <GlassPanel className="p-7 sm:p-9">
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-2 text-sm text-slate-400">{description}</p>
          <div className="mt-7">{children}</div>
        </GlassPanel>
        <div className="mt-6 text-center text-sm text-slate-400">{footer}</div>
        <div className="mt-8 text-center">
          <Link className="rounded text-xs text-slate-400 hover:text-slate-300" to="/">
            ← Back to convertx.com
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
