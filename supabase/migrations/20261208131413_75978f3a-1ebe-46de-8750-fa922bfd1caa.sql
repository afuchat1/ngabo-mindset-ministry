DROP POLICY "Scheduled updates visible to visitors" ON public.updates_ads;
DROP POLICY "Administrators manage updates" ON public.updates_ads;
CREATE POLICY "Visitors read scheduled updates" ON public.updates_ads FOR SELECT TO anon USING (starts_at <= now() AND ends_at > now());
CREATE POLICY "Members read scheduled updates or admins read all" ON public.updates_ads FOR SELECT TO authenticated USING ((starts_at <= now() AND ends_at > now()) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins add updates" ON public.updates_ads FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins edit updates" ON public.updates_ads FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins remove updates" ON public.updates_ads FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));