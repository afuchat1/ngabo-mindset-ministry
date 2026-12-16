import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { HumanVerification } from '@/components/human-verification';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AuthBrandHeader } from '@/components/auth-brand-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { genderOptions, memberProfileSchema, signupSchema } from '@/lib/member-platform';
import { humanVerificationRequired } from '@/lib/human-verification-mode';
import { DeveloperCredit } from '@/components/developer-credit';

export const Route = createFileRoute('/auth')({
  validateSearch: (search: { mode?: unknown }): { mode?: 'signin' | 'signup' } => search.mode === 'signup' ? { mode: 'signup' } : {},
  head: () => ({
    meta: [
      { title: 'Member sign in | NGABO (MMA)' },
      { name: 'description', content: 'Sign in or create a verified NGABO (MMA) member account.' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: AuthPage,
});

const countryCodes = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = countryCodes
  .map(code => ({ code, name: countryNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name));

function AuthPage() {
  const navigate = useNavigate();
  const { mode: requestedMode } = Route.useSearch();
  const [mode, setMode] = useState<'signin' | 'signup'>(requestedMode ?? 'signin');
  const [step, setStep] = useState<'choice' | 'email'>('choice');
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('prefer_not_to_say');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canResend, setCanResend] = useState(false);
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

  useEffect(() => {
    let active = true;
    async function continueVerifiedSession() {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active || sessionError) return;
      const user = data.session?.user;
      if (!user) return;

      const roles = await Promise.all((['admin', 'staff', 'support'] as const).map(role => supabase.rpc('has_role', { _user_id: user.id, _role: role })));
      if (!active) return;
      if (roles.some(role => role.error)) {
        setError('Could not check account access. Please try again.');
        return;
      }
      if (roles.some(role => role.data)) {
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
        setError('Could not load your member status. Please try again.');
        return;
      }
      const complete = Boolean(profile?.first_name?.trim() && profile.first_name !== 'Member' &&
        profile.last_name?.trim() && profile.phone?.trim() && profile.country?.trim() &&
        profile.age != null && profile.gender);
      await navigate({
        to: !complete ? '/complete-profile' :
          user.email_confirmed_at && profile?.email_verified_at && profile.approval_status === 'approved'
            ? '/dashboard' : '/pending-approval',
        replace: true,
      });
    }

    void continueVerifiedSession();
    return () => { active = false; };
  }, [navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === 'signup' && signupStep === 1) {
      const profile = memberProfileSchema.safeParse({ first_name: firstName, last_name: lastName, phone, country, age, gender });
      if (!profile.success) {
        setError(profile.error.issues[0]?.message ?? 'Please check your personal details.');
        return;
      }
      setError('');
      setSignupStep(2);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setCanResend(false);
    try {
      if (mode === 'signup') {
        const parsed = signupSchema.safeParse({
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          country,
          age,
          gender,
          password,
        });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check your details and try again.');
        await requireHumanVerification();
        const origin = window.location.origin;
        const result = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: `${origin}/pending-approval`,
            data: {
              first_name: parsed.data.first_name,
              last_name: parsed.data.last_name,
              phone: parsed.data.phone,
              country: parsed.data.country,
              age: String(parsed.data.age),
              gender: parsed.data.gender,
            },
          },
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          await navigate({ to: '/pending-approval', replace: true });
        } else {
          try { localStorage.setItem(`ngabo:verification-resend:${parsed.data.email.toLowerCase()}`, String(Date.now() + 60_000)); } catch { /* The server still enforces its own email rate limit. */ }
          await navigate({
            to: '/verify-email',
            search: { email: parsed.data.email },
            replace: true,
          });
        }
        return;
      }

      await requireHumanVerification();
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error || !result.data.user) {
        const text = result.error?.message.toLowerCase() ?? '';
        if (text.includes('confirm') || text.includes('verified')) {
          setCanResend(true);
          throw new Error('Verify your email before signing in. You can resend the verification link below.');
        }
        throw new Error('Email or password is incorrect.');
      }

      const userId = result.data.user.id;
      const roles = await Promise.all((['admin', 'staff', 'support'] as const).map(role => supabase.rpc('has_role', { _user_id: userId, _role: role })));
      if (roles.some(role => role.error)) throw new Error('Could not check account access. Try again.');
      if (roles.some(role => role.data)) {
        await navigate({ to: '/admin' });
        return;
      }

      const profile = await supabase
        .from('member_profiles')
        .select('approval_status,email_verified_at')
        .eq('user_id', result.data.user.id)
        .maybeSingle();
      if (profile.error) throw new Error('Could not load your member status. Please try again.');
      if (!result.data.user.email_confirmed_at || !profile.data?.email_verified_at) {
        setCanResend(true);
        setMessage('Verify your email before continuing. You can resend the verification link below.');
        await supabase.auth.signOut();
        return;
      }
      await navigate({ to: profile.data.approval_status === 'approved' ? '/dashboard' : '/pending-approval' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not continue.');
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await requireHumanVerification();
      const result = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/pending-approval` },
      });
      if (result.error) throw result.error;
      setMessage('A new verification link has been sent. Check your inbox and spam folder.');
      setCanResend(false);
    } catch {
      setError('Could not resend the verification email. Check the email address and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      // Always return OAuth users to the canonical production callback.
      // The callback resolves their role and member approval status before routing.
      const redirectTo = 'https://www.ngabomma.org/auth/callback';
      const result = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (result.error) throw result.error;
    } catch (err) {
      const reason = err instanceof Error ? err.message.toLowerCase() : '';
      setError(
        reason.includes('provider') || reason.includes('google')
          ? 'Google sign-in is not enabled yet. Please continue with email.'
          : 'Could not start Google sign-in. Please try again or continue with email.',
      );
      setBusy(false);
    }
  }

  const signup = mode === 'signup';
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <AuthBrandHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-5 grid w-full max-w-2xl grid-cols-2 gap-2 rounded-xl bg-muted p-2" aria-label="Choose sign in or registration">
          <Button
            type="button"
            size="lg"
            variant={mode === 'signin' ? 'default' : 'ghost'}
            aria-pressed={mode === 'signin'}
            className="h-14 text-base font-extrabold tracking-wide sm:h-16 sm:text-lg"
            onClick={() => {
              setMode('signin');
              setStep('choice');
              setSignupStep(1);
              setError('');
              setMessage('');
              setCanResend(false);
            }}
          >
            <LogIn className="size-5" /> SIGN IN
          </Button>
          <Button
            type="button"
            size="lg"
            variant={mode === 'signup' ? 'default' : 'ghost'}
            aria-pressed={mode === 'signup'}
            className="h-14 text-base font-extrabold tracking-wide sm:h-16 sm:text-lg"
            onClick={() => {
              setMode('signup');
              setStep('choice');
              setSignupStep(1);
              setError('');
              setMessage('');
              setCanResend(false);
            }}
          >
            <UserPlus className="size-5" /> REGISTER
          </Button>
        </div>
        {step === 'choice' ? (
          <section className="w-full max-w-md rounded-2xl border border-border/80 bg-card p-6 shadow-sm sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Member access</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">{signup ? 'Create your account' : 'Welcome back'}</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{signup ? 'Create your NGABO (MMA) member account.' : 'Choose how you’d like to sign in to your account.'}</p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            <div className="mt-6 space-y-3">
              <Button
                type="button"
                className="h-14 w-full text-base font-bold sm:h-16 sm:text-lg"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setMessage('');
                  setCanResend(false);
                  setSignupStep(1);
                  setStep('email');
                }}
              >
                {signup ? 'Create account with email' : 'Continue with email'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-14 w-full gap-3 bg-background text-base font-bold sm:h-16 sm:text-lg"
                disabled={busy}
                onClick={() => void continueWithGoogle()}
              >
                <GoogleMark />
                {busy ? 'Connecting…' : signup ? 'Create account with Google' : 'Continue with Google'}
              </Button>
            </div>
          </section>
        ) : (
          <section className="w-full max-w-2xl rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-8">
            <Button
              type="button"
              variant="ghost"
              className="-ml-3 mb-5 h-9 px-3 text-muted-foreground"
              onClick={() => {
                setError('');
                setMessage('');
                setCanResend(false);
                setStep('choice');
              }}
            >
              <ArrowLeft className="size-4" />
              Back to {signup ? 'registration options' : 'sign-in options'}
            </Button>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Member access</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight">{signup ? 'Create your account' : 'Welcome back'}</h1>
              {!signup && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Sign in to continue to your member or administrator dashboard.</p>}
            </div>

            {signup && (
              <div className="mt-6 mb-7">
                <div className="mb-3 flex items-center justify-between text-xs font-semibold">
                  <span className={signupStep === 1 ? 'text-primary' : 'text-muted-foreground'}>Personal details</span>
                  <span className={signupStep === 2 ? 'text-primary' : 'text-muted-foreground'}>Account details</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full bg-primary transition-all duration-300 ${signupStep === 1 ? 'w-1/2' : 'w-full'}`} />
                </div>
              </div>
            )}

            <form onSubmit={submit} className="space-y-4">
              {signup && signupStep === 1 && (
                <>
                  <h2 className="mb-2 text-lg font-bold">Your personal details</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label htmlFor="first-name">First name</Label><Input id="first-name" autoComplete="given-name" value={firstName} onChange={event => setFirstName(event.target.value)} required /></div>
                    <div className="space-y-2"><Label htmlFor="last-name">Last name</Label><Input id="last-name" autoComplete="family-name" value={lastName} onChange={event => setLastName(event.target.value)} required /></div>
                  </div>
                  <div className="space-y-2"><Label htmlFor="phone">Phone</Label><Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} required /></div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="country">Country</Label>
                      <Select value={country} onValueChange={setCountry}>
                        <SelectTrigger id="country" className="w-full">
                          <SelectValue placeholder="Select your country" />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {countries.map(option => (
                            <SelectItem key={option.code} value={option.name}>{option.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2"><Label htmlFor="age">Age</Label><Input id="age" type="number" min="1" max="120" inputMode="numeric" value={age} onChange={event => setAge(event.target.value)} required /></div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender</Label>
                    <select id="gender" value={gender} onChange={event => setGender(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {genderOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </div>
                </>
              )}
              {(!signup || signupStep === 2) && (
                <>
                  {signup && (
                    <div className="mb-2">
                      <h2 className="text-lg font-bold">Set up your sign-in</h2>
                      <Button type="button" variant="ghost" className="-ml-3 mt-2 h-8 px-3 text-sm text-muted-foreground" onClick={() => { setError(''); setSignupStep(1); }}>
                        <ArrowLeft className="size-4" /> Edit personal details
                      </Button>
                    </div>
                  )}
                  <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={signup ? 'new-password' : 'current-password'}
                        minLength={signup ? 10 : undefined}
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
                    {signup && <p className="text-xs text-muted-foreground">Minimum 10 characters.</p>}
                  </div>
                </>
              )}
              {(!signup || signupStep === 2) && <HumanVerification onToken={setHumanToken} resetSignal={humanResetSignal} />}
              {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
              {message && <p role="status" className="flex gap-2 rounded-lg bg-primary/10 p-3 text-sm text-foreground"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />{message}</p>}
              {canResend && <Button type="button" variant="outline" className="w-full" disabled={busy || !email.trim()} onClick={resendVerification}>Resend verification email</Button>}
              {signup && signupStep === 1 ? (
                <Button type="submit" disabled={busy} className="w-full">
                  Continue <ArrowRight className="size-4" />
                </Button>
              ) : (
                <Button type="submit" disabled={busy || !humanToken} className="w-full">
                  {signup ? <UserPlus /> : <LogIn />}
                  {busy ? 'Please wait…' : signup ? 'Create my account' : 'Sign in with email'}
                </Button>
              )}
            </form>

          </section>
        )}
        <footer className="mt-8 text-xs text-muted-foreground"><nav className="flex justify-center gap-5"><Link to="/terms" className="underline underline-offset-4">Terms of Service</Link><Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link></nav><DeveloperCredit /></footer>
      </main>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-[18px] shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.75 7.18l7.73 5.99c4.51-4.16 7.06-10.28 7.06-17.64Z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.75 24c0-1.59.28-3.13.77-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.97-6.19Z" transform="translate(1 0)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.81l-7.73-5.99c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(0 -3)" />
    </svg>
  );
}
