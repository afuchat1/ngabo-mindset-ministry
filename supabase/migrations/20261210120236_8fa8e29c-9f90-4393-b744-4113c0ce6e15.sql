DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('member_management_private.team_member_activity(uuid,integer)'::regprocedure) INTO definition;
 definition:=replace(definition,'''detail'',r.detail)', '''detail'',r.detail,''messages'',CASE WHEN r.key IN (''support'',''report'',''group'') THEN coalesce((SELECT jsonb_agg(jsonb_build_object(''id'',m.id,''sender_role'',m.sender_role,''body'',m.body,''created_at'',m.created_at) ORDER BY m.created_at) FROM public.support_messages m WHERE m.ticket_id::text=r.id),''[]''::jsonb) ELSE ''[]''::jsonb END)');
 EXECUTE definition;
END; $$;