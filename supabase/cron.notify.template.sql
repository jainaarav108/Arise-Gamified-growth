-- Reminders every 15 minutes. Fill in NOTIFY_SECRET (the value set with `supabase secrets set NOTIFY_SECRET=...`),
-- then run this once in Supabase → SQL Editor (after migration 0005_push.sql).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'arise-notify',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://pofmyqosrqdpnphbeqju.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'NOTIFY_SECRET'),
    body := '{}'::jsonb
  );
  $$
);
