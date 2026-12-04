create extension if not exists pg_cron with schema pg_catalog;
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ngabo-member-reminder-notifications';
    perform cron.schedule('ngabo-member-reminder-notifications', '0 3 * * *', 'select public.process_member_reminder_notifications();');
  end if;
end;
$$;
