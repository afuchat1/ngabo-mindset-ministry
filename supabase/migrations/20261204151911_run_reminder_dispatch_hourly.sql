select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'ngabo-member-reminder-notifications'),
  schedule := '0 * * * *'
);
