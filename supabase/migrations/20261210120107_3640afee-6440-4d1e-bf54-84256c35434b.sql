ALTER TABLE public.support_tickets ADD COLUMN ticket_type text NOT NULL DEFAULT 'support' CHECK (ticket_type IN ('support','report','group'));
CREATE OR REPLACE FUNCTION public.team_create_member_ticket(p_user_id uuid, p_subject text, p_message text, p_ticket_type text DEFAULT 'support') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role public.app_role; v_ticket public.support_tickets; v_profile public.member_profiles;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT role INTO v_role FROM public.user_roles WHERE user_id=auth.uid() AND role IN ('admin','staff','support') ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'staff' THEN 1 ELSE 2 END LIMIT 1;
 IF v_role IS NULL THEN RAISE EXCEPTION 'Team access required' USING ERRCODE='42501'; END IF;
 IF p_subject IS NULL OR length(trim(p_subject)) NOT BETWEEN 1 AND 160 OR p_message IS NULL OR length(trim(p_message)) NOT BETWEEN 1 AND 5000 OR p_ticket_type IS NULL OR p_ticket_type NOT IN ('support','report','group') THEN RAISE EXCEPTION 'Invalid ticket details'; END IF;
 SELECT * INTO v_profile FROM public.member_profiles WHERE user_id=p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
 INSERT INTO public.support_tickets(user_id,subject,status,ticket_type) VALUES(p_user_id,trim(p_subject),'awaiting_member',p_ticket_type) RETURNING * INTO v_ticket;
 INSERT INTO public.support_messages(ticket_id,sender_id,sender_role,body) VALUES(v_ticket.id,auth.uid(),v_role::text::public.support_sender_role,trim(p_message));
 RETURN jsonb_build_object('ticket_id',v_ticket.id,'ticket_number',v_ticket.ticket_number,'email',v_profile.email,'first_name',v_profile.first_name);
END; $$;
REVOKE ALL ON FUNCTION public.team_create_member_ticket(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.team_create_member_ticket(uuid,text,text,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.team_member_directory() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role IN ('admin','staff','support')) THEN RAISE EXCEPTION 'Team access required' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC),'[]'::jsonb) FROM (SELECT user_id,first_name,last_name,email,approval_status FROM public.member_profiles ORDER BY created_at DESC LIMIT 1000) p);
END; $$;
REVOKE ALL ON FUNCTION public.team_member_directory() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.team_member_directory() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.team_member_activity(p_user_id uuid, p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_sections jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role IN ('admin','staff','support')) THEN RAISE EXCEPTION 'Team access required' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.member_profiles WHERE user_id=p_user_id) THEN RAISE EXCEPTION 'Member not found'; END IF;
 WITH activity AS (
 SELECT 'roles' AS key, r.id::text AS id, r.role::text AS title, 'Assigned role'::text AS detail, r.created_at AS happened FROM public.user_roles r WHERE r.user_id=p_user_id
 UNION ALL SELECT t.ticket_type,t.id::text,'#'||lpad(t.ticket_number::text,6,'0')||' · '||t.subject,t.status::text,t.updated_at FROM public.support_tickets t WHERE t.user_id=p_user_id
 UNION ALL SELECT 'purchases',p.id::text,p.item_title,p.amount::text||' '||p.currency||' · '||p.status,p.created_at FROM public.purchase_tickets p WHERE p.user_id=p_user_id
 UNION ALL SELECT 'products',p.id::text,p.item_title,p.amount::text||' '||p.currency||' · '||p.status,p.created_at FROM public.purchase_tickets p WHERE p.user_id=p_user_id AND p.course_id IS NULL
 UNION ALL SELECT 'courses',e.id::text,c.title,c.price::text||' '||c.currency||' · Enrolled',e.enrolled_at FROM public.course_enrollments e JOIN public.courses c ON c.id=e.course_id WHERE e.user_id=p_user_id
 UNION ALL SELECT 'quizzes',a.id::text,q.title,a.score::text||' / '||a.total::text,a.submitted_at FROM public.quiz_attempts a JOIN public.quizzes q ON q.id=a.quiz_id WHERE a.user_id=p_user_id
 UNION ALL SELECT 'groups',m.group_id::text,g.name,CASE WHEN g.is_active THEN 'Active group' ELSE 'Inactive group' END,m.joined_at FROM public.network_group_members m JOIN public.network_groups g ON g.id=m.group_id WHERE m.user_id=p_user_id
 ), ranked AS (SELECT *,row_number() OVER(PARTITION BY key ORDER BY happened DESC,id) AS position FROM activity), sections(key,label) AS (VALUES ('roles','Assigned roles'),('support','Support tickets'),('report','Report tickets'),('group','Group tickets'),('purchases','Purchased items'),('products','Products'),('courses','Courses'),('quizzes','Quiz attempts'),('groups','Chat groups'))
 SELECT jsonb_agg(jsonb_build_object('key',s.key,'label',s.label,'count',(SELECT count(*) FROM activity a WHERE a.key=s.key),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'detail',r.detail) ORDER BY r.position) FROM ranked r WHERE r.key=s.key AND r.position>p_offset AND r.position<=p_offset+50),'[]'::jsonb))) INTO v_sections FROM sections s;
 RETURN jsonb_build_object('sections',v_sections);
END; $$;
REVOKE ALL ON FUNCTION public.team_member_activity(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.team_member_activity(uuid,integer) TO authenticated,service_role;
DO $$ DECLARE f record; definition text; BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('support_team_list_tickets','support_team_reply_to_ticket') LOOP
 definition:=pg_get_functiondef(f.oid);
 definition:=replace(definition,'public.has_role(auth.uid(), ''support''::public.app_role)','(public.has_role(auth.uid(), ''support''::public.app_role) or public.has_role(auth.uid(), ''staff''::public.app_role))');
 EXECUTE definition;
 END LOOP;
END; $$;