-- Guild quests: any member can post a daily quest for the whole guild.
-- Guild rankings: guilds compete on their members' combined XP.

create table public.guild_quests (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  detail text not null default '' check (char_length(detail) <= 60),
  stat text not null check (stat in ('STR','AGI','VIT','INT','PER')),
  tier text not null check (tier in ('easy','normal','hard')),
  created_by uuid not null references auth.users on delete cascade,
  creator_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.guild_quests (guild_id) where active;

alter table public.guild_quests enable row level security;
create policy "members read guild quests" on public.guild_quests for select using (guild_id = public.my_guild());
grant select on public.guild_quests to authenticated;
grant select, insert, update, delete on public.guild_quests to service_role;

create function public.create_guild_quest(q_title text, q_detail text, q_stat text, q_tier text) returns public.guild_quests
language plpgsql security definer set search_path = public as $$
declare
  gid uuid := my_guild();
  q guild_quests;
  who text;
begin
  if gid is null then raise exception 'Join a guild first'; end if;
  if (select count(*) from guild_quests where guild_id = gid and active) >= 10 then
    raise exception 'Your guild already has 10 guild quests. Remove one first.';
  end if;
  select name into who from profiles where id = auth.uid();
  insert into guild_quests (guild_id, title, detail, stat, tier, created_by, creator_name)
    values (gid, trim(q_title), coalesce(trim(q_detail), ''), q_stat, q_tier, auth.uid(), coalesce(who, 'Hunter'))
    returning * into q;
  insert into activity (guild_id, player_id, name, kind, payload)
    values (gid, auth.uid(), coalesce(who, 'Hunter'), 'guildQuestPosted', jsonb_build_object('title', q.title));
  return q;
end $$;

-- the creator or the guild founder can retire a quest
create function public.remove_guild_quest(q_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update guild_quests q set active = false
  where q.id = q_id and q.guild_id = my_guild()
    and (q.created_by = auth.uid() or exists (select 1 from guilds g where g.id = q.guild_id and g.owner_id = auth.uid()));
  if not found then raise exception 'Only the quest creator or the guild founder can remove it'; end if;
end $$;

-- every guild, ranked by this week's combined XP (only names and totals are shown)
create function public.guild_rankings() returns table (
  guild_id uuid, name text, members bigint, week_xp bigint, total_xp bigint, is_mine boolean
)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, count(m.player_id),
    coalesce(sum(case when p.week_start = date_trunc('week', current_date)::date then p.week_xp else 0 end), 0),
    coalesce(sum(p.total_xp), 0),
    g.id = my_guild()
  from guilds g
  join guild_members m on m.guild_id = g.id
  left join profiles p on p.id = m.player_id
  group by g.id
  order by 4 desc, 5 desc
  limit 50
$$;

revoke execute on function public.create_guild_quest(text, text, text, text), public.remove_guild_quest(uuid), public.guild_rankings() from anon, public;
grant execute on function public.create_guild_quest(text, text, text, text), public.remove_guild_quest(uuid), public.guild_rankings() to authenticated;

alter publication supabase_realtime add table public.guild_quests;

-- per-player count of guild quests completed (shown on the leaderboard)
alter table public.profiles add column if not exists guild_quests_done integer not null default 0;
