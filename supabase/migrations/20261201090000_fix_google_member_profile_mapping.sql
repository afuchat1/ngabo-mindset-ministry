-- Complete Google OAuth profile provisioning and safely backfill existing accounts.
-- Google supplies name/given_name/family_name; phone, age and gender remain user-provided.
CREATE OR REPLACE FUNCTION public.create_member_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  metadata jsonb := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  parsed_age smallint;
  full_name text;
  given_name text;
  family_name text;
BEGIN
  full_name := NULLIF(btrim(COALESCE(metadata->>'full_name', metadata->>'name', '')), '');
  given_name := NULLIF(btrim(COALESCE(metadata->>'first_name', metadata->>'given_name', '')), '');
  family_name := NULLIF(btrim(COALESCE(metadata->>'last_name', metadata->>'family_name', '')), '');

  IF given_name IS NULL AND full_name IS NOT NULL THEN
    given_name := split_part(full_name, ' ', 1);
  END IF;
  IF family_name IS NULL AND full_name IS NOT NULL AND position(' ' in full_name) > 0 THEN
    family_name := btrim(substr(full_name, position(' ' in full_name) + 1));
  END IF;

  IF COALESCE(metadata->>'age', '') ~ '^[0-9]{1,3}$' THEN
    parsed_age := (metadata->>'age')::smallint;
    IF parsed_age NOT BETWEEN 1 AND 120 THEN parsed_age := NULL; END IF;
  END IF;

  INSERT INTO public.member_profiles (
    user_id, first_name, last_name, email, phone, country, age, gender, email_verified_at
  ) VALUES (
    NEW.id,
    COALESCE(given_name, 'Member'),
    COALESCE(family_name, ''),
    COALESCE(NEW.email, ''),
    COALESCE(NULLIF(btrim(metadata->>'phone'), ''), ''),
    COALESCE(NULLIF(btrim(metadata->>'country'), ''), ''),
    parsed_age,
    CASE WHEN metadata->>'gender' IN ('female','male','non_binary','other','prefer_not_to_say')
      THEN metadata->>'gender' ELSE 'prefer_not_to_say' END,
    NEW.email_confirmed_at
  )
  ON CONFLICT (user_id) DO UPDATE SET
    first_name = CASE WHEN public.member_profiles.first_name IN ('', 'Member')
      THEN EXCLUDED.first_name ELSE public.member_profiles.first_name END,
    last_name = CASE WHEN public.member_profiles.last_name = ''
      THEN EXCLUDED.last_name ELSE public.member_profiles.last_name END,
    email = EXCLUDED.email,
    email_verified_at = COALESCE(public.member_profiles.email_verified_at, EXCLUDED.email_verified_at),
    updated_at = now();

  INSERT INTO public.user_roles(user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.member_approvals(user_id, status)
  VALUES (NEW.id, 'pending')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Repair profiles created before Google name mapping was available.
UPDATE public.member_profiles AS p
SET first_name = COALESCE(
      NULLIF(btrim(u.raw_user_meta_data->>'first_name'), ''),
      NULLIF(btrim(u.raw_user_meta_data->>'given_name'), ''),
      NULLIF(split_part(COALESCE(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''), ' ', 1), ''),
      p.first_name
    ),
    last_name = COALESCE(
      NULLIF(btrim(u.raw_user_meta_data->>'last_name'), ''),
      NULLIF(btrim(u.raw_user_meta_data->>'family_name'), ''),
      NULLIF(btrim(regexp_replace(COALESCE(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', ''), '^\\S+\\s*', '')), ''),
      p.last_name
    ),
    email = COALESCE(u.email, p.email),
    updated_at = now()
FROM auth.users AS u
WHERE p.user_id = u.id
  AND (p.first_name IN ('', 'Member') OR p.last_name = '');
