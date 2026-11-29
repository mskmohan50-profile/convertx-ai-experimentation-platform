import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthShell } from '@/components/layout/AuthShell';
import { Alert, Button, Input } from '@/components/ui';
import { isRateLimitError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [busy, setBusy] = useState(false);

  const destination = (location.state as { from?: string } | null)?.from || '/dashboard';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setRateLimited(false);
    setBusy(true);
    try {
      await login({ email, password });
      navigate(destination, { replace: true });
    } catch (submitError) {
      const limited = isRateLimitError(submitError);
      setRateLimited(limited);
      setError(limited ? 'Too many login attempts. Please wait before trying again.' : submitError instanceof Error ? submitError.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to your ConvertX workspace to keep experimenting."
      footer={
        <>
          New here? <Link className="font-semibold text-violet-300 hover:text-violet-200" to="/register">Create an account</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {rateLimited && <Alert tone="amber" title="Rate limited">Please wait a moment before signing in again.</Alert>}
        {error && !rateLimited && <Alert tone="red" title="Sign in failed">{error}</Alert>}
        <Input
          label="Work email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
        />
        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••"
        />
        <Button type="submit" fullWidth size="lg" loading={busy} disabled={rateLimited}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}
