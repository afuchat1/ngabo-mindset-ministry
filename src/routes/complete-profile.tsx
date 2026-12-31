import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AuthBrandHeader } from '@/components/auth-brand-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/searchable-select';

export const Route = createFileRoute('/complete-profile')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Complete your profile | NGABO (MMA) Member Space' }, { name: 'description', content: 'Complete your NGABO membership registration details.' }, { property: 'og:title', content: 'Complete your profile | NGABO (MMA) Member Space' }, { property: 'og:description', content: 'Complete your NGABO membership registration details.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: CompleteProfilePage,
});

function CompleteProfilePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '', country: '', age: '', gender: 'prefer_not_to_say' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { await navigate({ to: '/auth', replace: true }); return; }
      const { data, error: profileError } = await supabase.from('member_profiles')
        .select('first_name,last_name,phone,country,age,gender').eq('user_id', auth.user.id).maybeSingle();
      if (!active) return;
      if (profileError || !data) { setError('We could not load your account details. Please try again.'); setLoading(false); return; }
      setForm({
        first_name: data.first_name === 'Member' ? '' : data.first_name || '',
        last_name: data.last_name || '', phone: data.phone || '', country: data.country || '',
        age: data.age == null ? '' : String(data.age), gender: data.gender || 'prefer_not_to_say',
      });
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [navigate]);

  function change(key: keyof typeof form, value: string) { setForm(current => ({ ...current, [key]: value })); }

  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    const age = Number(form.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) { setError('Enter a valid age.'); setSaving(false); return; }
    try {
      const { error: saveError } = await supabase.rpc('update_member_profile', {
        p_first_name: form.first_name.trim(), p_last_name: form.last_name.trim(),
        p_phone: form.phone.trim(), p_country: form.country.trim(), p_age: age, p_gender: form.gender,
      });
      if (saveError) throw saveError;
      await navigate({ to: '/pending-approval', replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile. Please try again.');
    } finally { setSaving(false); }
  }

  return <div className="min-h-screen bg-background"><AuthBrandHeader />
    <main className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-xl items-center justify-center px-4 py-10">
      <section className="w-full rounded-2xl border bg-card p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">NGABO member registration</p>
        <h1 className="mt-2 text-2xl font-bold">Complete your profile</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your Google account provided your name and email. Please complete the remaining details so we can process your membership.</p>
        {loading ? <p role="status" className="py-8 text-sm text-muted-foreground">Loading your details…</p> :
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="complete-first">First name</Label><Input id="complete-first" autoComplete="given-name" required maxLength={100} value={form.first_name} onChange={e => change('first_name', e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="complete-last">Last name</Label><Input id="complete-last" autoComplete="family-name" required maxLength={100} value={form.last_name} onChange={e => change('last_name', e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="complete-phone">Phone number</Label><Input id="complete-phone" type="tel" autoComplete="tel" required maxLength={40} value={form.phone} onChange={e => change('phone', e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="complete-country">Country</Label><Input id="complete-country" autoComplete="country-name" required maxLength={100} value={form.country} onChange={e => change('country', e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="complete-age">Age</Label><Input id="complete-age" type="number" inputMode="numeric" min={1} max={120} required value={form.age} onChange={e => change('age', e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="complete-gender">Gender</Label><SearchableSelect id="complete-gender" ariaLabel="Gender" placeholder="Choose your gender" searchPlaceholder="Search options" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={form.gender} onChange={value => change('gender', value)} options={[{ value: "prefer_not_to_say", label: "Prefer not to say" }, { value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "non_binary", label: "Non-binary" }, { value: "other", label: "Other" }]} /></div>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading || saving}>{saving ? 'Saving your details…' : 'Save and continue'}</Button>
          </form>}
      </section>
    </main>
  </div>;
}
