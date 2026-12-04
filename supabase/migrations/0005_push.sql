-- Push notifications: one row per device that turned reminders on.
-- The app writes its own rows; the `notify` function (service role) reads them and sends.

create table public.push_subscriptions (
  endpoint text primary key,
  player_id uuid not null references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  timezone text not null default 'UTC',
  -- which reminders this device wants
  prefs jsonb not null default '{"morning": true, "evening": true, "gate": true, "weekly": true}',
  -- the local date each kind of reminder was last sent, so none goes out twice a day
  sent jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (player_id);

alter table public.push_subscriptions enable row level security;
create policy "own devices: read" on public.push_subscriptions for select using (player_id = auth.uid());
create policy "own devices: add" on public.push_subscriptions for insert with check (player_id = auth.uid());
create policy "own devices: change" on public.push_subscriptions for update using (player_id = auth.uid()) with check (player_id = auth.uid());
create policy "own devices: remove" on public.push_subscriptions for delete using (player_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;
