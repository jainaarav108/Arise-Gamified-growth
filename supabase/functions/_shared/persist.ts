// Saving a player's game state + keeping their public leaderboard row in sync.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { dateKey, levelInfo, rankForLevel, weekStart } from './game/engine.ts';
import type { GameState, SystemEvent } from './game/types.ts';

export class Conflict extends Error {}

export async function loadState(admin: SupabaseClient, uid: string) {
  const { data, error } = await admin.from('player_state').select('state, version').eq('player_id', uid).maybeSingle();
  if (error) throw error;
  return data as { state: GameState; version: number } | null;
}

/** Writes the save with an optimistic lock. Throws Conflict if another request saved first. */
export async function saveState(
  admin: SupabaseClient,
  uid: string,
  prev: { state: GameState; version: number } | null,
  next: GameState,
  events: SystemEvent[],
) {
  if (!next.player) {
    // player reset: drop save + leaderboard row
    await admin.from('player_state').delete().eq('player_id', uid);
    await admin.from('profiles').delete().eq('id', uid);
    return;
  }

  if (prev) {
    const { data, error } = await admin
      .from('player_state')
      .update({ state: next, version: prev.version + 1, updated_at: new Date().toISOString() })
      .eq('player_id', uid)
      .eq('version', prev.version)
      .select('version');
    if (error) throw error;
    if (!data?.length) throw new Conflict();
  } else {
    const { error } = await admin.from('player_state').insert({ player_id: uid, state: next, version: 1 });
    if (error?.code === '23505') throw new Conflict();
    if (error) throw error;
  }

  await updateProfile(admin, uid, prev?.state ?? null, next);
  await postActivity(admin, uid, next.player.name, events);
}

async function updateProfile(admin: SupabaseClient, uid: string, prev: GameState | null, next: GameState) {
  const p = next.player!;
  const tz = p.timezone;
  const today = dateKey(new Date(), tz);
  const thisWeek = weekStart(today);

  const { data: row } = await admin.from('profiles').select('week_xp, week_start').eq('id', uid).maybeSingle();
  const prevTotal = prev?.player && prev.player.createdAt === p.createdAt ? prev.player.totalXp : 0;
  let weekXp = row && row.week_start === thisWeek ? row.week_xp : 0;
  weekXp = Math.max(0, weekXp + (p.totalXp - prevTotal));

  const lvl = levelInfo(p.totalXp).level;
  const t = next.today;
  const { error } = await admin.from('profiles').upsert({
    id: uid,
    name: p.name,
    level: lvl,
    rank: rankForLevel(lvl),
    total_xp: p.totalXp,
    week_xp: weekXp,
    week_start: thisWeek,
    streak: p.streak,
    best_streak: p.bestStreak,
    days_cleared: p.daysCleared,
    quests_completed: p.questsCompleted,
    today_done: t?.quests.filter((q) => q.done).length ?? 0,
    today_total: t?.quests.length ?? 0,
    today_date: t?.date ?? null,
    hard_mode: p.hardMode,
    guild_quests_done: p.guildQuestsDone ?? 0,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

async function postActivity(admin: SupabaseClient, uid: string, name: string, events: SystemEvent[]) {
  const notable = events.filter((e) => ['levelUp', 'rankUp', 'dailyClear', 'penalty', 'guildQuest', 'shieldUsed'].includes(e.kind));
  if (!notable.length) return;
  const { data: m } = await admin.from('guild_members').select('guild_id').eq('player_id', uid).maybeSingle();
  if (!m) return;
  await admin.from('activity').insert(notable.map((e) => ({ guild_id: m.guild_id, player_id: uid, name, kind: e.kind, payload: e })));
}
