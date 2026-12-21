import { supabase } from '@/integrations/supabase/client';
import { notifyAdminsOfNewMember } from './join-notice';

export type AccessRole = 'admin' | 'support' | 'staff';

export type AccessProfile = {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  country: string | null;
  age: number | null;
  gender: string | null;
  approval_status: string | null;
  email_verified_at: string | null;
};

export type AccessState = {
  userId: string | null;
  emailConfirmed: boolean;
  roles: Record<AccessRole, boolean>;
  isTeam: boolean;
  profile: AccessProfile | null;
  profileComplete: boolean;
  destination: 'signed-out' | 'admin' | 'member' | 'pending';
};

const TTL_MS = 30_000;

let cached: { state: AccessState; at: number } | null = null;
let inflight: Promise<AccessState> | null = null;

const signedOut: AccessState = {
  userId: null,
  emailConfirmed: false,
  roles: { admin: false, support: false, staff: false },
  isTeam: false,
  profile: null,
  profileComplete: false,
  destination: 'signed-out',
};

function profileIsComplete(profile: AccessProfile | null) {
  return Boolean(
    profile?.first_name?.trim() && profile.first_name !== 'Member' &&
    profile.last_name?.trim() && profile.phone?.trim() && profile.country?.trim() &&
    profile.age != null && profile.gender,
  );
}

async function loadAccess(): Promise<AccessState> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.user) return signedOut;
  const user = session.user;

  const [admin, support, staff] = await Promise.all([
    supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }),
    supabase.rpc('has_role', { _user_id: user.id, _role: 'support' }),
    supabase.rpc('has_role', { _user_id: user.id, _role: 'staff' }),
  ]);
  if (admin.error || support.error || staff.error) {
    throw new Error('Could not verify account permissions. Please try again.');
  }
  const roles = { admin: Boolean(admin.data), support: Boolean(support.data), staff: Boolean(staff.data) };
  const isTeam = roles.admin || roles.support || roles.staff;
  const emailConfirmed = Boolean(user.email_confirmed_at);
  // A member's first visit tells the administrators they joined; the server
  // records the send, so repeated visits stay silent.
  if (!isTeam) void notifyAdminsOfNewMember(user.id);

  if (isTeam) {
    return { userId: user.id, emailConfirmed, roles, isTeam, profile: null, profileComplete: true, destination: 'admin' };
  }

  const { data, error: profileError } = await supabase
    .from('member_profiles')
    .select('first_name,last_name,phone,country,age,gender,approval_status,email_verified_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (profileError) throw new Error('Could not load your member status. Please try again.');

  const profile = (data ?? null) as AccessProfile | null;
  const approved = emailConfirmed && Boolean(profile?.email_verified_at) && profile?.approval_status === 'approved';
  return {
    userId: user.id,
    emailConfirmed,
    roles,
    isTeam,
    profile,
    profileComplete: profileIsComplete(profile),
    destination: approved ? 'member' : 'pending',
  };
}

function refreshAccess(): Promise<AccessState> {
  if (inflight) return inflight;
  inflight = loadAccess().then(
    state => {
      cached = { state, at: Date.now() };
      inflight = null;
      return state;
    },
    error => {
      inflight = null;
      throw error;
    },
  );
  return inflight;
}

/**
 * Resolves the signed-in user's roles and member status once and reuses the
 * result, so route guards never hold up a navigation on the network: a cached
 * state is returned immediately and refreshed in the background once it is
 * older than the TTL. Only the very first call waits on the server. Cleared
 * whenever the auth state changes.
 */
export function getAccess(force = false): Promise<AccessState> {
  if (force) {
    cached = null;
    inflight = null;
    return refreshAccess();
  }
  if (cached) {
    if (Date.now() - cached.at >= TTL_MS) void refreshAccess().catch(() => {});
    return Promise.resolve(cached.state);
  }
  return refreshAccess();
}

export function clearAccessCache() {
  cached = null;
  inflight = null;
}
