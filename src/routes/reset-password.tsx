import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AuthBrandHeader } from '@/components/auth-brand-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DeveloperCredit } from '@/components/developer-credit';

export const Route = createFileRoute('/reset-password')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Set a new password | NGABO (MMA)' },
      { name: 'description', content: 'Choose a new password for your NGABO (MMA) member account.' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'checking' | 'ready' | 'expired' | 'done'>('checking');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const code = url.searchParams.get('code');
    const tokenHash = url.searchParams.get('token_hash');
    const otpType = url.searchParams.get('type') ?? hash.get('type');
    const linkError = url.searchParams.get('error_description') ?? hash.get('error_description') ?? url.searchParams.get('error') ?? hash.get('error');

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) setStatus('ready');
    });

    async function resolveRecoveryLink() {
      if (linkError) {
        if (active) setStatus('expired');
        return;
      }
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        setStatus(exchangeError ? 'expired' : 'ready');
        return;
      }
      if (tokenHash && otpType === 'recovery') {
        const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
        if (!active) return;
        setStatus(otpError ? 'expired' : 'ready');
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setStatus(current => (current === 'ready' || current === 'done' ? current : data.session ? 'ready' : 'expired'));
    }
    void resolveRecoveryLink();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Drop the one-time token from the address bar once it has been used.
  useEffect(() => {
    if (status !== 'ready' && status !== 'done') return;
    if (!window.location.search && !window.location.hash) return;
    window.history.replaceState({}, '', '/reset-password');
  }, [status]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 10) {
      setError('Your new password must be at least 10 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await supabase.auth.updateUser({ password });
      if (result.error) throw result.error;
      setPassword('');
      setStatus('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password. Please request a new link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AuthBrandHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <section className="w-full max-w-md rounded-xl border border-border/80 bg-card p-6 shadow-sm">
          {status === 'checking' && (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Set a new password</h1>
              <p role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">
                Checking your reset link…
              </p>
            </>
          )}

          {status === 'expired' && (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Reset link expired</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                This password reset link is no longer valid. Request a new one from the sign-in page.
              </p>
              <Button type="button" className="mt-5 w-full" onClick={() => void navigate({ to: '/auth', search: { forgot: true }, replace: true })}>
                Request a new link
              </Button>
            </>
          )}

          {status === 'ready' && (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Set a new password</h1>
              <p className="mt-1 text-sm text-muted-foreground">Choose a new password for your account.</p>
              <form onSubmit={submit} className="mt-5 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="new-password">New password</Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={10}
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                      className="pr-11"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(value => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">Minimum 10 characters.</p>
                </div>
                {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={busy}>
                  <KeyRound className="size-4" />
                  {busy ? 'Saving…' : 'Update password'}
                </Button>
              </form>
            </>
          )}

          {status === 'done' && (
            <>
              <h1 className="text-xl font-semibold tracking-tight">Password updated</h1>
              <p role="status" className="mt-2 flex gap-2 text-sm text-foreground">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                Your new password is saved. Continue to your account.
              </p>
              <Button type="button" className="mt-5 w-full" onClick={() => void navigate({ to: '/auth', replace: true })}>
                Continue
              </Button>
            </>
          )}
        </section>
        <footer className="mt-8 text-xs text-muted-foreground">
          <nav className="flex justify-center gap-5">
            <Link to="/terms" className="underline underline-offset-4">Terms of Service</Link>
            <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
          </nav>
          <DeveloperCredit />
        </footer>
      </main>
    </div>
  );
}
