-- Guild Gates: twice a week, on days picked at random per guild, a Gate opens for 48 hours.
-- It has 3 quests whose targets scale with the guild's active members. Members add what they did
-- (+ / −); when every target is met the Gate is cleared and each contributor can claim XP and Gold
-- (once: the player's save records claimed Gates). The `game` function opens Gates and pays rewards; contributions go
-- through contribute_gate() so two members tapping at once never lose an update.

create table public.gates (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds on delete cascade,
  title text not null,
  rank text not null check (rank in ('E','D','C','B','A','S')),
  opened_on date not null,                 -- one Gate per guild per day at most
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  members int not null check (members > 0),
  status text not null default 'open' check (status in ('open','cleared','failed')),
  cleared_at timestamptz,
  reward_xp int not null,
  reward_gold int not null,
  unique (guild_id, opened_on)
);
create index on public.gates (guild_id, opens_at desc);

create table public.gate_quests (
  id uuid primary key default gen_random_uuid(),
  gate_id uuid not null references public.gates on delete cascade,
  position int not null,
  template text not null,
  title text not null,
  unit text not null,
  stat text not null check (stat in ('STR','AGI','VIT','INT','PER')),
  step int not null check (step > 0),
  target int not null check (target > 0),
  progress int not null default 0 check (progress >= 0)
);
create index on public.gate_quests (gate_id);

create table public.gate_contributions (
  quest_id uuid not null references public.gate_quests on delete cascade,
  player_id uuid not null references auth.users on delete cascade,
  name text not null,
  amount int not null default 0 check (amount >= 0),
  updated_at timestamptz not null default now(),
  primary key (quest_id, player_id)
);

alter table public.gates enable row level security;
alter table public.gate_quests enable row level security;
alter table public.gate_contributions enable row level security;

create policy "members read gates" on public.gates for select using (guild_id = public.my_guild());
create policy "members read gate quests" on public.gate_quests for select
  using (exists (select 1 from public.gates g where g.id = gate_id and g.guild_id = public.my_guild()));
create policy "members read contributions" on public.gate_contributions for select
  using (exists (select 1 from public.gate_quests q join public.gates g on g.id = q.gate_id where q.id = quest_id and g.guild_id = public.my_guild()));

grant select on public.gates, public.gate_quests, public.gate_contributions to authenticated;
grant select, insert, update, delete on public.gates, public.gate_quests, public.gate_contributions to service_role;

-- Add (delta > 0) or take back (delta < 0) part of your effort on an open Gate quest.
-- You can only take back what you added. Clears the Gate when all 3 targets are met.
create function public.contribute_gate(q_id uuid, delta int) returns public.gate_quests
language plpgsql security definer set search_path = public as $$
declare
  q gate_quests;
  g gates;
  mine int;
  who text;
  applied int;
begin
  if delta = 0 or abs(delta) > 1000 then raise exception 'Invalid amount'; end if;
  select * into q from gate_quests where id = q_id for update;
  if not found then raise exception 'Gate quest not found'; end if;
  select * into g from gates where id = q.gate_id for update;
  if g.guild_id is distinct from my_guild() then raise exception 'That Gate belongs to another guild'; end if;
  if g.status <> 'open' or g.closes_at < now() then raise exception 'This Gate is closed'; end if;

  select coalesce(amount, 0) into mine from gate_contributions where quest_id = q_id and player_id = auth.uid();
  mine := coalesce(mine, 0);
  applied := greatest(delta, -mine);              -- never below zero for this player
  if applied = 0 then return q; end if;

  select name into who from profiles where id = auth.uid();
  insert into gate_contributions (quest_id, player_id, name, amount)
    values (q_id, auth.uid(), coalesce(who, 'Hunter'), mine + applied)
    on conflict (quest_id, player_id) do update set amount = excluded.amount, name = excluded.name, updated_at = now();
  update gate_quests set progress = greatest(0, progress + applied) where id = q_id returning * into q;

  if not exists (select 1 from gate_quests where gate_id = g.id and progress < target) then
    update gates set status = 'cleared', cleared_at = now() where id = g.id;
    insert into activity (guild_id, player_id, name, kind, payload)
      values (g.guild_id, auth.uid(), coalesce(who, 'Hunter'), 'gateCleared', jsonb_build_object('title', g.title, 'rank', g.rank));
  end if;
  return q;
end $$;

grant execute on function public.contribute_gate(uuid, int) to authenticated;

alter publication supabase_realtime add table public.gates, public.gate_quests, public.gate_contributions;
