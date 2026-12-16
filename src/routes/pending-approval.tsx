import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, Clock3, LogOut, MailCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { SiteHeader } from '@/components/site-header';
import { SupportFab } from '@/components/member-platform/support-fab';
import '@/components/member-platform/workspace.css';

export const Route = createFileRoute('/pending-approval')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Registration status | NGABO (MMA)' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: PendingApprovalPage,
});

function PendingApprovalPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'pending' | 'rejected' | 'unverified' | 'signed-out' | 'error'>('loading');
  const [hasSession, setHasSession] = useState(false);
  const [ticketNumber, setTicketNumber] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [name, setName] = useState('Member');

  useEffect(() => {
    let active = true;
    async function load() {
      // Restore the browser-persisted session before making any access decision.
      // getSession() reads the local session; getUser() then validates it with Auth.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionError) {
        setStatus('error');
        return;
      }
      if (!sessionData.session) {
        setStatus('signed-out');
        return;
      }

      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      // An Auth/network failure is not evidence that the user signed out.
      if (authError) {
        setStatus('error');
        return;
      }
      if (!auth.user) {
        setStatus('signed-out');
        return;
      }
      setHasSession(true);
      if (!auth.user.email_confirmed_at) {
        setStatus('unverified');
        return;
      }
      const role = await supabase.rpc('has_role', { _user_id: auth.user.id, _role: 'admin' });
      if (!active) return;
      if (role.error) {
        setStatus('error');
        return;
      }
      if (role.data) {
        await navigate({ to: '/admin', replace: true });
        return;
      }
      const [profile, approval] = await Promise.all([
        supabase.from('member_profiles').select('first_name,last_name,phone,country,age,gender,approval_status,email_verified_at').eq('user_id', auth.user.id).maybeSingle(),
        supabase.from('member_approvals').select('registration_number,status,rejection_reason').eq('user_id', auth.user.id).maybeSingle(),
      ]);
      if (!active) return;
      // The profile holds the authoritative status; the approval row only adds the
      // ticket number and the decline reason.
      if (profile.error || !profile.data) {
        setStatus('error');
        return;
      }
      const complete = Boolean(profile.data.first_name?.trim() && profile.data.first_name !== 'Member' &&
        profile.data.last_name?.trim() && profile.data.phone?.trim() && profile.data.country?.trim() &&
        profile.data.age != null && profile.data.gender);
      if (!complete) { await navigate({ to: '/complete-profile', replace: true }); return; }
      setName(profile.data.first_name || 'Member');
      setTicketNumber(approval.data?.registration_number ?? null);
      setRejectionReason(approval.data?.rejection_reason ?? null);
      if (profile.data.approval_status === 'approved') {
        await navigate({ to: '/dashboard', replace: true });
      } else if (profile.data.approval_status === 'rejected') {
        setStatus('rejected');
      } else {
        setStatus('pending');
      }
    }
    void load();
    return () => { active = false; };
  }, [navigate]);

  function pageShell(content: ReactNode) {
    return (
      <div className="flex min-h-[100dvh] flex-col bg-background">
        <SiteHeader minimal />
        {content}
        {hasSession && <SupportFab unreadCount={0} greeting onClick={() => void navigate({ to: "/member-support" })} />}
      </div>
    );
  }

  async function signOut() {
    await supabase.auth.signOut();
    await navigate({ to: '/auth', replace: true });
  }

  if (status === 'loading') return pageShell(<main className="flex flex-1 items-center justify-center px-4 pb-24 pt-6"><p role="status">Checking your account…</p></main>);
  if (status === 'signed-out') return pageShell(<main className="flex flex-1 items-center justify-center px-4 pb-24 pt-6"><section className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm"><MailCheck className="mx-auto size-10 text-primary" /><h1 className="mt-5 text-2xl font-extrabold">Check your email</h1><p className="mt-3 text-muted-foreground">Sign in after verifying your email to see your member account status.</p><Button asChild className="mt-6 w-full"><Link to="/auth">Go to sign in</Link></Button></section></main>);
  if (status === 'unverified') return pageShell(<main className="flex flex-1 items-center justify-center px-4 pb-24 pt-6"><section className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm"><MailCheck className="mx-auto size-10 text-primary" /><h1 className="mt-5 text-2xl font-extrabold">Verify your email</h1><p className="mt-3 text-muted-foreground">Use the link in your email to verify your address. Then sign in to check your approval status.</p><Button asChild className="mt-6 w-full"><Link to="/auth">Return to sign in</Link></Button></section></main>);

  return pageShell(
    <main className="flex flex-1 items-center justify-center bg-muted/50 px-4 pb-24 pt-6">
      <section className="w-full max-w-lg rounded-3xl border bg-card p-7 shadow-lg sm:p-10">
        {status === 'pending' ? <Clock3 className="size-11 text-primary" /> : status === 'rejected' ? <MailCheck className="size-11 text-primary" /> : <CheckCircle2 className="size-11 text-destructive" />}
        <p className="mt-6 text-sm font-bold uppercase tracking-widest text-primary">NGABO member access</p>
        <h1 className="mt-2 text-3xl font-extrabold">
          {status === 'pending' ? `Thanks, ${name}` : status === 'rejected' ? 'Registration not completed' : 'We could not check your status'}
        </h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          {status === 'pending'
            ? 'Your email is verified and your registration has been received by the NGABO team. We will notify you when your registration is processed.'
            : status === 'rejected'
              ? rejectionReason
                ? `We could not complete your registration. Reason: ${rejectionReason}. Please contact the NGABO team if you need help.`
                : 'We could not complete your registration. Please contact the NGABO team for assistance.'
              : 'Please try again later. Your account is still safe; no changes were made.'}
        </p>
        {ticketNumber !== null && <p className="mt-5 rounded-xl bg-muted p-4 text-sm"><span className="font-semibold">Registration ticket</span><br /><span className="font-mono text-base font-semibold tracking-wide text-foreground">#{String(ticketNumber).padStart(6, '0')}</span></p>}
        {status === 'error' && <Button className="mt-6 w-full" onClick={() => window.location.reload()}>Try again</Button>}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Button variant="ghost" className="flex-1" onClick={signOut}><LogOut />Sign out</Button>
        </div>
      </section>
    </main>
  );
}
