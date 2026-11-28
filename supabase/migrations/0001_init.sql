-- Arise database (Milestone 2).
-- Design: the full game save lives in player_state.state (jsonb) and can ONLY be written
-- by the `game` edge function, which runs the same engine as the app. Players can read
-- their own save; guildmates can read each other's public profile row (leaderboard).

-- ---------- saves (server-only writes) ----------
create table public.player_state (
  player_id uuid primary key references auth.users on delete cascade,
  state jsonb not null,
  version integer not null default 0,     -- optimistic lock against double taps
  updated_at timestamptz not null default now()
);

-- ---------- public profile = leaderboard row (server-only writes) ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  level integer not null default 1,
  rank text not null default 'E',
  total_xp integer not null default 0,
  week_xp integer not null default 0,
  week_start date not null default current_date,
  streak integer not null default 0,
  best_streak integer not null default 0,
  days_cleared integer not null default 0,
  quests_completed integer not null default 0,
  today_done integer not null default 0,
  today_total integer not null default 0,
  today_date date,
  hard_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------- guilds ----------
create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  invite_code text not null unique,
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

-- one guild per player
create table public.guild_members (
  player_id uuid primary key references auth.users on delete cascade,
  guild_id uuid not null references public.guilds on delete cascade,
  joined_at timestamptz not null default now()
);
create index on public.guild_members (guild_id);

create table public.activity (
  id bigint generated always as identity primary key,
  guild_id uuid not null references public.guilds on delete cascade,
  player_id uuid not null references auth.users on delete cascade,
  name text not null,
  kind text not null,                     -- joined | levelUp | rankUp | dailyClear | penalty
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.activity (guild_id, created_at desc);

-- ---------- row level security ----------
alter table public.player_state enable row level security;
alter table public.profiles enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;
alter table public.activity enable row level security;

create function public.my_guild() returns uuid
language sql stable security definer set search_path = public as $$
  select guild_id from guild_members where player_id = auth.uid()
$$;

create policy "read own save" on public.player_state for select using (player_id = auth.uid());

create policy "read self and guildmates" on public.profiles for select using (
  id = auth.uid() or id in (select player_id from public.guild_members where guild_id = public.my_guild())
);

create policy "read my guild" on public.guilds for select using (id = public.my_guild());
create policy "read my roster" on public.guild_members for select using (guild_id = public.my_guild());
create policy "read my guild feed" on public.activity for select using (guild_id = public.my_guild());
-- no insert/update/delete policies: all writes go through the functions below or the edge function

-- ---------- guild actions ----------
create function public.create_guild(guild_name text) returns public.guilds
language plpgsql security definer set search_path = public as $$
declare
  g guilds;
  code text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from guild_members where player_id = auth.uid()) then
    raise exception 'You are already in a guild';
  end if;
  loop
    code := upper(substr(translate(md5(random()::text || clock_timestamp()::text), '01', ''), 1, 6));
    exit when char_length(code) = 6 and not exists (select 1 from guilds where invite_code = code);
  end loop;
  insert into guilds (name, invite_code, owner_id) values (trim(guild_name), code, auth.uid()) returning * into g;
  insert into guild_members (player_id, guild_id) values (auth.uid(), g.id);
  insert into activity (guild_id, player_id, name, kind)
    select g.id, auth.uid(), coalesce((select name from profiles where id = auth.uid()), 'Hunter'), 'founded';
  return g;
end $$;

create function public.join_guild(code text) returns public.guilds
language plpgsql security definer set search_path = public as $$
declare
  g guilds;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from guild_members where player_id = auth.uid()) then
    raise exception 'You are already in a guild';
  end if;
  select * into g from guilds where invite_code = upper(trim(code));
  if g.id is null then raise exception 'No guild with that code'; end if;
  if (select count(*) from guild_members where guild_id = g.id) >= 20 then
    raise exception 'That guild is full (20 players)';
  end if;
  insert into guild_members (player_id, guild_id) values (auth.uid(), g.id);
  insert into activity (guild_id, player_id, name, kind)
    select g.id, auth.uid(), coalesce((select name from profiles where id = auth.uid()), 'Hunter'), 'joined';
  return g;
end $$;

create function public.leave_guild() returns void
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  delete from guild_members where player_id = auth.uid() returning guild_id into gid;
  if gid is not null and not exists (select 1 from guild_members where guild_id = gid) then
    delete from guilds where id = gid;
  end if;
end $$;

revoke execute on function public.create_guild(text), public.join_guild(text), public.leave_guild() from anon;

-- ---------- live updates ----------
alter publication supabase_realtime add table public.profiles, public.activity;
