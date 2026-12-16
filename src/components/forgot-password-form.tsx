import { useState, type FormEvent } from 'react';
import { ArrowLeft, MailCheck, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HumanVerification } from '@/components/human-verification';
import { humanVerificationRequired } from '@/lib/human-verification-mode';

export function ForgotPasswordForm({ initialEmail = '', onBack }: { initialEmail?: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [humanToken, setHumanToken] = useState('');
  const [humanResetSignal, setHumanResetSignal] = useState(0);

  async function requireHumanVerification() {
    if (!humanVerificationRequired) return;
    if (!humanToken) throw new Error('Please complete the human verification first.');
    let response: Response;
    try {
      response = await fetch('/api/verify-human', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: humanToken }),
      });
    } finally {
      setHumanToken('');
      setHumanResetSignal(value => value + 1);
    }
    if (!response.ok) throw new Error('Human verification could not be confirmed. Please try again.');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!address) {
      setError('Enter the email address on your account.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await requireHumanVerification();
      const result = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) throw result.error;
      setMessage(`If ${address} has an account, a reset link is on its way. Check your inbox and spam folder.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset link. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="w-full max-w-md rounded-xl border border-border/80 bg-card p-6 shadow-sm">
      <Button
        type="button"
        variant="ghost"
        className="-ml-3 mb-3 h-8 px-2 text-sm text-muted-foreground"
        onClick={onBack}
      >
        <ArrowLeft className="size-4" />
        Back
      </Button>
      <h1 className="text-xl font-semibold tracking-tight">Forgot password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter your account email and we will send you a link to set a new password.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="reset-email">Email</Label>
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            required
          />
        </div>
        <HumanVerification onToken={setHumanToken} resetSignal={humanResetSignal} />
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {message && (
          <p role="status" className="flex gap-2 rounded-lg bg-primary/10 p-3 text-sm text-foreground">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            {message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy || !humanToken}>
          <Send className="size-4" />
          {busy ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
    </section>
  );
}
