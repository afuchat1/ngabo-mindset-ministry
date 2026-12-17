-- The platform-email edge function authenticates its caller with a signed-in user
-- token. A database trigger can only present the project's public key, which the
-- function gateway rejects with "Invalid JWT" (and which carries no user for the
-- function's own recipient checks), so approval emails are now sent from the
-- authenticated administrator request instead of from the database.
--
-- The trigger, its queue function and the read-back RPC are removed. The
-- notification columns stay on member_approvals so earlier delivery history
-- remains readable.

drop trigger if exists member_approvals_notify_email on public.member_approvals;

drop function if exists public.notify_member_approval_change();

drop function if exists public.member_approval_email_result(uuid);
