import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-navy-950 px-5 text-center">
      <p className="text-7xl font-black text-violet-400/40">404</p>
      <h1 className="mt-4 text-2xl font-bold text-white">This page took a different variant.</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">The route you requested does not exist in ConvertX.</p>
      <Link to="/" className="mt-7"><Button>Back to home</Button></Link>
    </div>
  );
}
