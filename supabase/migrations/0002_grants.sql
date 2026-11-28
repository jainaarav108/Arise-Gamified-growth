-- Newer Supabase projects don't expose tables to the API automatically.
-- Logged-in players get READ access (row level security still limits what rows they see);
-- all writes go through the guild functions or the `game` edge function (service_role).
grant usage on schema public to anon, authenticated, service_role;

grant select on public.player_state, public.profiles, public.guilds, public.guild_members, public.activity to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant execute on function public.my_guild(), public.create_guild(text), public.join_guild(text), public.leave_guild() to authenticated;
