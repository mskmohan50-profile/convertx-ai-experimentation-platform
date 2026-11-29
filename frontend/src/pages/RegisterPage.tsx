import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthShell } from '@/components/layout/AuthShell';
import { Alert, Button, Input } from '@/components/ui';
import { isRateLimitError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', full_name: '', workspace_name: '' });
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [busy, setBusy] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setRateLimited(false);
    setBusy(true);
    try {
      await register(form);
      navigate('/dashboard', { replace: true });
    } catch (submitError) {
      const limited = isRateLimitError(submitError);
      setRateLimited(limited);
      setError(limited ? 'Too many requests. Please wait before trying again.' : submitError instanceof Error ? submitError.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create your workspace"
      description="Build, test, and learn from your landing pages in one place."
      footer={
        <>
          Already have an account? <Link className="font-semibold text-violet-300 hover:text-violet-200" to="/login">Sign in</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {rateLimited && <Alert tone="amber" title="Rate limited">Please wait a moment before trying again.</Alert>}
        {error && !rateLimited && <Alert tone="red" title="Registration failed">{error}</Alert>}
        <Input label="Full name" autoComplete="name" required value={form.full_name} onChange={(event) => update('full_name', event.target.value)} />
        <Input label="Work email" type="email" autoComplete="email" required value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="you@company.com" />
        <Input label="Workspace name" required value={form.workspace_name} onChange={(event) => update('workspace_name', event.target.value)} placeholder="Acme Growth" />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="Use at least 8 characters."
          value={form.password}
          onChange={(event) => update('password', event.target.value)}
        />
        <Button type="submit" fullWidth size="lg" loading={busy} disabled={rateLimited}>
          Create workspace
        </Button>
      </form>
    </AuthShell>
  );
}
