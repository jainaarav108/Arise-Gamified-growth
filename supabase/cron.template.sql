-- Hourly "midnight reset" for every player (handles every timezone).
-- Fill in PROJECT_REF and CRON_SECRET (the same value set with `supabase secrets set CRON_SECRET=...`),
-- then run this once in Supabase → SQL Editor.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'arise-tick-all',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/tick-all',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET'),
    body := '{}'::jsonb
  );
  $$
);
