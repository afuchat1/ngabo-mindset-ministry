CREATE TABLE public.updates_ads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
 description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 2000),
 image_url text NOT NULL CHECK (char_length(image_url) <= 2048 AND image_url ~* '^https://[^/@[:space:]]+([/?#]|$)' AND image_url !~* '^https://[^/]*@'),
 destination_url text NOT NULL CHECK (char_length(destination_url) <= 2048 AND destination_url ~* '^https://[^/@[:space:]]+([/?#]|$)' AND destination_url !~* '^https://[^/]*@'),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.updates_ads TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.updates_ads TO authenticated;
GRANT ALL ON public.updates_ads TO service_role;
ALTER TABLE public.updates_ads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Scheduled updates visible to visitors" ON public.updates_ads FOR SELECT TO anon, authenticated USING (starts_at <= now() AND ends_at > now());
CREATE POLICY "Administrators manage updates" ON public.updates_ads FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE INDEX updates_ads_window_idx ON public.updates_ads (starts_at, ends_at);
CREATE FUNCTION public.touch_updates_ads() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER updates_ads_updated BEFORE UPDATE ON public.updates_ads FOR EACH ROW EXECUTE FUNCTION public.touch_updates_ads();