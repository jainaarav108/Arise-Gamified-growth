/**
 * Guild Gates: which days a guild gets a Gate, and what the Gate asks for.
 * Pure functions, shared by the server (which opens real Gates) and the guest demo.
 */
import { addDays, daysBetween, rankForLevel, stableHash, weekStart } from './engine.ts';
import { GATE_QUESTS } from './quests.ts';
import type { Rank, Stat } from './types.ts';

/** A Gate stays open this long after it appears. */
export const GATE_HOURS = 48;

/** XP and Gold each contributor gets when the Gate is cleared, by the Gate's rank. */
export const GATE_REWARD: Record<Rank, { xp: number; gold: number }> = {
  E: { xp: 120, gold: 60 },
  D: { xp: 160, gold: 80 },
  C: { xp: 220, gold: 110 },
  B: { xp: 300, gold: 150 },
  A: { xp: 400, gold: 200 },
  S: { xp: 550, gold: 275 },
};

const NAMES = ['Gate of Ash', 'Crimson Hollow', 'Frozen Spire', 'Iron Labyrinth', 'Sunken Temple', 'Shadow Marsh', 'Ember Rift', 'Hall of Echoes'];

/** The two days (0 = Monday … 6 = Sunday) a guild's Gates open in the week starting `week`. */
export function gateDays(guildId: string, week: string): [number, number] {
  const h = stableHash(`${guildId}:${week}`);
  const first = h % 7;
  // the second one comes 2–4 days later, so they never overlap inside the week
  const second = (first + 2 + ((h >>> 3) % 3)) % 7;
  return [first, second].sort((a, b) => a - b) as [number, number];
}

/** Is `date` (YYYY-MM-DD) a Gate day for this guild? */
export function isGateDay(guildId: string, date: string): boolean {
  return gateDays(guildId, weekStart(date)).includes(daysBetween(weekStart(date), date));
}

/** The next date a Gate will appear for this guild, from `date` on (within two weeks). */
export function nextGateDay(guildId: string, date: string): string | null {
  for (let i = 0; i < 14; i++) {
    const d = addDays(date, i);
    if (isGateDay(guildId, d)) return d;
  }
  return null;
}

export interface GateQuestPlan {
  position: number;
  template: string;
  title: string;
  unit: string;
  stat: Stat;
  step: number;
  target: number;
}

export interface GatePlan {
  title: string;
  rank: Rank;
  members: number;
  reward_xp: number;
  reward_gold: number;
  quests: GateQuestPlan[];
}

/**
 * Design a Gate: 3 quests on 3 different stats, each target sized for the guild's active members
 * (for example "Walk 15 km" for 3 active members), rounded up to whole + steps.
 */
export function designGate(guildId: string, date: string, activeMembers: number, avgLevel: number): GatePlan {
  const members = Math.max(1, Math.min(50, Math.round(activeMembers)));
  const seed = `${guildId}:${date}`;
  const order = [...GATE_QUESTS].sort((a, b) => stableHash(seed + a.id) - stableHash(seed + b.id));
  const picked: typeof GATE_QUESTS = [];
  for (const t of order) if (picked.length < 3 && !picked.some((p) => p.stat === t.stat)) picked.push(t);
  const rank = rankForLevel(Math.max(1, Math.round(avgLevel)));
  const quests = picked.map((t, i) => {
    const target = Math.ceil((t.perMember * members) / t.step) * t.step;
    return { position: i, template: t.id, title: t.title.replace('{n}', String(target)), unit: t.unit, stat: t.stat, step: t.step, target };
  });
  return {
    title: `${rank}-Rank ${NAMES[stableHash(seed) % NAMES.length]}`,
    rank,
    members,
    reward_xp: GATE_REWARD[rank].xp,
    reward_gold: GATE_REWARD[rank].gold,
    quests,
  };
}
