import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AuthBrandHeader } from '@/components/auth-brand-header';

export const Route = createFileRoute('/auth/callback')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Completing sign in | NGABO (MMA)' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState('Completing your secure sign-in…');

  useEffect(() => {
    let active = true;
    let completed = false;

    async function routeAuthenticatedUser() {
      if (completed) return;
      const { data, error } = await supabase.auth.getSession();
      if (!active || error) {
        if (active) setMessage('We could not complete sign-in. Please return to the sign-in page and try again.');
        return;
      }
      const user = data.session?.user;
      if (!user) return;

      completed = true;
      setMessage('Checking your account access…');

      const [admin, support] = await Promise.all([
        supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }),
        supabase.rpc('has_role', { _user_id: user.id, _role: 'support' }),
      ]);
      if (!active) return;
      if (admin.error || support.error) {
        completed = false;
        setMessage('We could not verify your account permissions. Please try again.');
        return;
      }
      if (admin.data || support.data) {
        await navigate({ to: '/admin', replace: true });
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('member_profiles')
        .select('first_name,last_name,phone,country,age,gender,approval_status,email_verified_at')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!active) return;
      if (profileError) {
        completed = false;
        setMessage('We could not load your member status. Please try again.');
        return;
      }
      const profileComplete = Boolean(
        profile &&
        profile.first_name?.trim() &&
        profile.first_name !== 'Member' &&
        profile.last_name?.trim() &&
        profile.phone?.trim() &&
        profile.country?.trim() &&
        profile.age != null &&
        profile.gender
      );
      if (!profileComplete) {
        await navigate({ to: '/complete-profile', replace: true });
        return;
      }
      await navigate({
        to: user.email_confirmed_at && profile?.email_verified_at && profile.approval_status === 'approved'
          ? '/dashboard'
          : '/pending-approval',
        replace: true,
      });
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
        // Defer Supabase queries until after its auth event callback has completed.
        queueMicrotask(() => { void routeAuthenticatedUser(); });
      }
    });
    void routeAuthenticatedUser();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AuthBrandHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <div className="w-full space-y-4">
          <h1 className="text-2xl font-bold">Finishing your sign-in</h1>
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
          <Link to="/auth" className="inline-flex text-sm font-semibold text-primary underline underline-offset-4">Return to sign in</Link>
        </div>
      </main>
    </div>
  );
}
