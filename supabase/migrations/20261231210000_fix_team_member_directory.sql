-- Fix the team member directory used by team member pickers (including the
-- admin reminders page). The previous version selected rows without
-- created_at and then ordered the aggregated JSON by p.created_at, which
-- raised 42703 ("column p.created_at does not exist") and made every member
-- picker fail to load users.
CREATE OR REPLACE FUNCTION member_management_private.team_member_directory()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('admin', 'staff', 'support')
  ) THEN
    RAISE EXCEPTION 'Team access required' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC), '[]'::jsonb)
    FROM (
      SELECT user_id, first_name, last_name, email, approval_status, created_at
      FROM public.member_profiles
      ORDER BY created_at DESC
      LIMIT 1000
    ) p
  );
END;
$$;
