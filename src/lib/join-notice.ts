import { notifyTeamOfNewMember } from './notifications.functions';

const STORAGE_PREFIX = 'ngabo:join-notified:';

/**
 * Asks the server to email the team about this member's first visit. The
 * server-side claim is the real de-duplication; the stored flag only saves the
 * round trip on later visits in the same browser.
 */
export async function notifyAdminsOfNewMember(userId: string): Promise<void> {
  const key = `${STORAGE_PREFIX}${userId}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch { /* storage can be unavailable; the server claim still de-duplicates */ }
  try {
    await notifyTeamOfNewMember();
  } catch {
    return;
  }
  try {
    localStorage.setItem(key, '1');
  } catch { /* ignore */ }
}
