/**
 * Arise game engine: every rule lives here as pure functions.
 * The UI calls these and shows the returned SystemEvents. When the Supabase
 * backend arrives, the same rules move into database functions so XP can't be
 * edited from the browser.
 */
import { PENALTY_QUESTS, QUEST_LIBRARY, TIER_REWARD } from './quests.ts';
import type {
  DailyQuest,
  GuildQuest,
  ItemId,
  Reward,
  Focus,
  GameState,
  Player,
  QuestTemplate,
  Rank,
  Stat,
  SystemEvent,
  Today,
} from './types.ts';
import { STATS } from './types.ts';

export const POINTS_PER_LEVEL = 3;
export const STAT_XP_PER_POINT = 100;

// ---------- dates ----------
/** YYYY-MM-DD in the given IANA timezone (server), or the device's own timezone (browser). */
export function dateKey(d: Date = new Date(), tz?: string): string {
  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch {
      /* unknown timezone: fall back to local */
    }
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(key, -dow);
}

export function deviceTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

// ---------- levels & ranks ----------
/** XP needed to go from `level` to `level + 1`. */
export const xpForLevel = (level: number) => 50 + 25 * level;

export function levelInfo(totalXp: number) {
  let level = 1;
  let rest = Math.max(0, totalXp);
  while (rest >= xpForLevel(level)) {
    rest -= xpForLevel(level);
    level++;
  }
  return { level, into: rest, need: xpForLevel(level) };
}

export const RANKS: { rank: Rank; minLevel: number; name: string }[] = [
  { rank: 'E', minLevel: 1, name: 'E-Rank Hunter' },
  { rank: 'D', minLevel: 10, name: 'D-Rank Hunter' },
  { rank: 'C', minLevel: 20, name: 'C-Rank Hunter' },
  { rank: 'B', minLevel: 35, name: 'B-Rank Hunter' },
  { rank: 'A', minLevel: 50, name: 'A-Rank Hunter' },
  { rank: 'S', minLevel: 70, name: 'S-Rank Hunter' },
];

/** Milestone 1: rank follows level. Milestone 4 adds Rank-Up Trials as a second requirement. */
export function rankForLevel(level: number): Rank {
  let r: Rank = 'E';
  for (const x of RANKS) if (level >= x.minLevel) r = x.rank;
  return r;
}

export function nextRank(level: number) {
  return RANKS.find((r) => r.minLevel > level) ?? null;
}

export function streakMultiplier(streak: number): number {
  if (streak >= 30) return 2;
  if (streak >= 14) return 1.5;
  if (streak >= 7) return 1.25;
  if (streak >= 3) return 1.1;
  return 1;
}

export function nextMultiplierAt(streak: number): number | null {
  for (const s of [3, 7, 14, 30]) if (streak < s) return s;
  return null;
}

// ---------- stats ----------
export function statValue(p: Player, s: Stat): number {
  return p.baseStats[s] + p.allocated[s] + Math.floor(p.statXp[s] / STAT_XP_PER_POINT);
}

export function unspentPoints(p: Player): number {
  const spent = STATS.reduce((n, s) => n + p.allocated[s], 0);
  return POINTS_PER_LEVEL * (levelInfo(p.totalXp).level - 1) + (p.bonusPoints ?? 0) - spent;
}

// ---------- quests ----------
export function allTemplates(state: GameState): QuestTemplate[] {
  return [...QUEST_LIBRARY, ...state.customQuests];
}

function toDaily(t: QuestTemplate): DailyQuest {
  const r = TIER_REWARD[t.tier];
  return { templateId: t.id, title: t.title, detail: t.detail, stat: t.stat, xp: r.xp, gold: r.gold, done: false };
}

function pickPenalty(date: string): DailyQuest {
  const seed = date.split('-').reduce((n, x) => n + Number(x), 0);
  const p = PENALTY_QUESTS[seed % PENALTY_QUESTS.length];
  return { templateId: 'penalty', title: p.title, detail: p.detail, stat: 'STR', xp: 25, gold: 0, done: false };
}

function buildToday(state: GameState, date: string, penalty: boolean): Today {
  const map = new Map(allTemplates(state).map((t) => [t.id, t]));
  const quests = state.activeQuestIds.map((id) => map.get(id)).filter(Boolean).map((t) => toDaily(t!));
  return { date, quests, penalty: penalty ? pickPenalty(date) : null, clearedBonusGiven: false, awarded: {}, bonus: null };
}

// ---------- xp ----------
function applyXp(state: GameState, xp: number, gold: number, reason: string, events: SystemEvent[]): GameState {
  const p = state.player!;
  const before = levelInfo(p.totalXp).level;
  const player: Player = { ...p, totalXp: Math.max(0, p.totalXp + xp), gold: Math.max(0, p.gold + gold) };
  const after = levelInfo(player.totalXp).level;
  if (after > before) {
    events.push({ kind: 'levelUp', level: after, points: POINTS_PER_LEVEL * (after - before) });
    if (rankForLevel(after) !== rankForLevel(before)) events.push({ kind: 'rankUp', rank: rankForLevel(after) });
  } else if (after < before) {
    events.push({ kind: 'levelDown', level: after });
  }
  return {
    ...state,
    player,
    log: [{ ts: Date.now(), xp, gold, reason }, ...state.log].slice(0, 300),
  };
}

function applyStatXp(state: GameState, stat: Stat, amount: number, events: SystemEvent[]): GameState {
  const p = state.player!;
  const before = statValue(p, stat);
  const player = { ...p, statXp: { ...p.statXp, [stat]: Math.max(0, p.statXp[stat] + amount) } };
  const after = statValue(player, stat);
  if (after > before) events.push({ kind: 'statUp', stat, value: after });
  return { ...state, player };
}

// ---------- actions ----------
export interface AwakenInput {
  name: string;
  focus: Focus[];
  hardMode: boolean;
  questIds: string[];
  timezone?: string;
}

export function awaken(state: GameState, input: AwakenInput, now = new Date()): GameState {
  const base = { STR: 10, AGI: 10, VIT: 10, INT: 10, PER: 10 } as Record<Stat, number>;
  const bonus: Record<Focus, Stat[]> = {
    body: ['STR', 'AGI'],
    health: ['VIT'],
    mind: ['INT'],
    focus: ['PER'],
    discipline: ['PER', 'VIT'],
  };
  for (const f of input.focus) for (const s of bonus[f]) base[s] += 2;
  const zero = { STR: 0, AGI: 0, VIT: 0, INT: 0, PER: 0 };
  const player: Player = {
    name: input.name.trim() || 'Hunter',
    createdAt: now.getTime(),
    hardMode: input.hardMode,
    timezone: input.timezone,
    baseStats: base,
    allocated: { ...zero },
    statXp: { ...zero },
    totalXp: 0,
    gold: 0,
    streak: 0,
    bestStreak: 0,
    questsCompleted: 0,
    daysCleared: 0,
    penaltiesTaken: 0,
  };
  const next: GameState = { ...state, player, activeQuestIds: input.questIds, history: {}, log: [], today: null };
  return { ...next, today: buildToday(next, dateKey(now, input.timezone), false) };
}

/**
 * Run on app open and every minute. Closes out finished days: records history,
 * and if the Daily Quest was failed (or the app wasn't opened), breaks the streak,
 * applies Penalty Zone, and seals tomorrow behind a penalty quest.
 */
export function tick(state: GameState, now = new Date()): { state: GameState; events: SystemEvent[] } {
  const events: SystemEvent[] = [];
  if (!state.player) return { state, events };
  const todayKey = dateKey(now, state.player.timezone);
  if (!state.today) return { state: { ...state, today: buildToday(state, todayKey, false) }, events };
  const gap = daysBetween(state.today.date, todayKey);
  if (gap <= 0) return { state, events };

  let s = state;
  const t = s.today!;
  const total = t.quests.length;
  const doneCount = t.quests.filter((q) => q.done).length;
  const lastCleared = total === 0 || t.clearedBonusGiven;
  const history = { ...s.history };
  history[t.date] = { done: doneCount, total, cleared: lastCleared, penalty: !!t.penalty };
  // days the app was never opened count as failed days
  for (let i = 1; i < gap; i++) history[addDays(t.date, i)] = { done: 0, total, cleared: total === 0, penalty: false };
  s = { ...s, history };

  const missedDays = (lastCleared ? 0 : 1) + (total === 0 ? 0 : gap - 1);
  const unresolvedPenalty = !!t.penalty && !t.penalty.done;
  const failed = missedDays > 0 || unresolvedPenalty;

  let penalize = failed;
  const shields = s.player!.inventory?.shield ?? 0;
  if (failed && shields > 0) {
    // Streak Shield: absorbs the failure. Streak survives (but doesn't grow), no penalty.
    const p = s.player!;
    s = { ...s, player: { ...p, inventory: { ...p.inventory, shield: shields - 1 } } };
    events.unshift({ kind: 'shieldUsed', streak: p.streak });
    penalize = false;
  }

  if (penalize) {
    const p = s.player!;
    const brokenStreak = p.streak;
    let xpLost = 0;
    if (p.hardMode) {
      const lvl = levelInfo(p.totalXp).level;
      xpLost = Math.round(xpForLevel(lvl) * 0.25 * Math.min(Math.max(missedDays, 1), 3));
    }
    s = { ...s, player: { ...p, streak: 0, penaltiesTaken: p.penaltiesTaken + 1 } };
    if (xpLost) s = applyXp(s, -xpLost, 0, 'Penalty Zone', events);
    events.unshift({ kind: 'penalty', missedDays: Math.max(missedDays, 1), xpLost, brokenStreak });
  }

  s = { ...s, today: buildToday(s, todayKey, penalize) };
  return { state: s, events };
}

export function isSealed(today: Today | null): boolean {
  return !!today?.penalty && !today.penalty.done;
}

export function toggleQuest(state: GameState, templateId: string): { state: GameState; events: SystemEvent[] } {
  const events: SystemEvent[] = [];
  const t = state.today;
  if (!state.player || !t || isSealed(t)) return { state, events };
  const idx = t.quests.findIndex((q) => q.templateId === templateId);
  if (idx < 0) return { state, events };
  const quest = t.quests[idx];
  let s: GameState = state;

  if (!quest.done) {
    const mult = streakMultiplier(s.player!.streak) * (t.boost ?? 1);
    const xp = Math.round(quest.xp * mult);
    const quests = t.quests.map((q, i) => (i === idx ? { ...q, done: true } : q));
    s = { ...s, today: { ...t, quests, awarded: { ...t.awarded, [templateId]: xp } } };
    s = applyXp(s, xp, quest.gold, quest.title, events);
    s = applyStatXp(s, quest.stat, xp, events);
    s = { ...s, player: { ...s.player!, questsCompleted: s.player!.questsCompleted + 1 } };

    if (quests.every((q) => q.done) && !t.clearedBonusGiven) {
      const bonusXp = 30 + 5 * quests.length;
      const bonusGold = 25;
      const p = s.player!;
      const streak = p.streak + 1;
      s = {
        ...s,
        player: { ...p, streak, bestStreak: Math.max(p.bestStreak, streak), daysCleared: p.daysCleared + 1 },
        today: { ...s.today!, clearedBonusGiven: true, bonus: { xp: bonusXp, gold: bonusGold } },
      };
      events.unshift({ kind: 'dailyClear', xp: bonusXp, gold: bonusGold, streak });
      s = applyXp(s, bonusXp, bonusGold, 'Daily Quest Clear', events);
    }
  } else {
    // undo a mis-tap: take back exactly what was given
    const xp = t.awarded[templateId] ?? quest.xp;
    const quests = t.quests.map((q, i) => (i === idx ? { ...q, done: false } : q));
    const awarded = { ...t.awarded };
    delete awarded[templateId];
    s = { ...s, today: { ...t, quests, awarded } };
    s = applyXp(s, -xp, -quest.gold, `Undo: ${quest.title}`, events);
    s = applyStatXp(s, quest.stat, -xp, events);
    s = { ...s, player: { ...s.player!, questsCompleted: Math.max(0, s.player!.questsCompleted - 1) } };
    if (t.clearedBonusGiven && t.bonus) {
      const p = s.player!;
      s = {
        ...s,
        player: { ...p, streak: Math.max(0, p.streak - 1), daysCleared: Math.max(0, p.daysCleared - 1) },
        today: { ...s.today!, clearedBonusGiven: false, bonus: null },
      };
      s = applyXp(s, -t.bonus.xp, -t.bonus.gold, 'Undo: Daily Quest Clear', events);
    }
  }
  return { state: s, events };
}

export function clearPenalty(state: GameState): { state: GameState; events: SystemEvent[] } {
  const events: SystemEvent[] = [];
  const t = state.today;
  if (!state.player || !t?.penalty || t.penalty.done) return { state, events };
  let s: GameState = { ...state, today: { ...t, penalty: { ...t.penalty, done: true } } };
  events.push({ kind: 'penaltyCleared' });
  s = applyXp(s, t.penalty.xp, 0, 'Survived the Penalty Zone', events);
  return { state: s, events };
}

export function allocatePoint(state: GameState, stat: Stat): GameState {
  const p = state.player;
  if (!p || unspentPoints(p) <= 0) return state;
  return { ...state, player: { ...p, allocated: { ...p.allocated, [stat]: p.allocated[stat] + 1 } } };
}

/** Change the daily quest list. Today keeps finished quests; new ones are added unfinished. */
export function setActiveQuests(state: GameState, ids: string[]): GameState {
  let s: GameState = { ...state, activeQuestIds: ids };
  const t = s.today;
  if (t && !t.clearedBonusGiven) {
    const map = new Map(allTemplates(s).map((x) => [x.id, x]));
    const kept = t.quests.filter((q) => q.done || ids.includes(q.templateId));
    const added = ids.filter((id) => !kept.some((q) => q.templateId === id)).map((id) => map.get(id)).filter(Boolean).map((x) => toDaily(x!));
    s = { ...s, today: { ...t, quests: [...kept, ...added] } };
  }
  return s;
}

/** New ids are made on the device and checked by the server, so both sides agree on them. */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const validId = (id: unknown, prefix: string): id is string => typeof id === 'string' && new RegExp(`^${prefix}-[a-z0-9]{4,20}$`).test(id);

export function addCustomQuest(state: GameState, quest: Omit<QuestTemplate, 'id' | 'custom' | 'focus'>, id = newId('custom')): GameState {
  if (state.customQuests.some((q) => q.id === id)) return state;
  const t: QuestTemplate = { ...quest, id, custom: true, focus: [] };
  return setActiveQuests({ ...state, customQuests: [...state.customQuests, t] }, [...state.activeQuestIds, t.id]);
}

export function removeCustomQuest(state: GameState, id: string): GameState {
  const s = setActiveQuests(state, state.activeQuestIds.filter((x) => x !== id));
  return { ...s, customQuests: s.customQuests.filter((q) => q.id !== id) };
}

export const EMPTY_STATE: GameState = {
  player: null,
  activeQuestIds: [],
  customQuests: [],
  today: null,
  history: {},
  log: [],
};

// ---------- shop ----------
export const ITEMS: Record<ItemId, { name: string; icon: string; cost: number; desc: string }> = {
  shield: { name: 'Streak Shield', icon: '🛡', cost: 300, desc: 'Absorbs one failed day automatically. Your streak survives and no penalty is given.' },
  potion: { name: 'XP Potion', icon: '⚗', cost: 200, desc: 'Doubles XP from every quest you complete today.' },
  pass: { name: 'Penalty Pass', icon: '🎫', cost: 250, desc: 'Escape the Penalty Zone instantly and unseal your quests.' },
  elixir: { name: 'Stat Elixir', icon: '✧', cost: 400, desc: 'Grants +1 stat point to spend.' },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

type Result = { state: GameState; events: SystemEvent[] };
const same = (state: GameState): Result => ({ state, events: [] });

export function itemCount(p: Player, id: ItemId): number {
  return p.inventory?.[id] ?? 0;
}

export function buyItem(state: GameState, id: ItemId): Result {
  const p = state.player;
  const item = ITEMS[id];
  if (!p || !item || p.gold < item.cost) return same(state);
  const events: SystemEvent[] = [{ kind: 'purchase', title: item.name, cost: item.cost }];
  let s: GameState = { ...state, player: { ...p, inventory: { ...p.inventory, [id]: itemCount(p, id) + 1 }, goldSpent: (p.goldSpent ?? 0) + item.cost } };
  s = applyXp(s, 0, -item.cost, `Bought ${item.name}`, events);
  return { state: s, events };
}

/** Use an item from the inventory. The Streak Shield is used automatically, not by hand. */
export function useItem(state: GameState, id: ItemId): Result {
  const p = state.player;
  const t = state.today;
  if (!p || !t || itemCount(p, id) <= 0) return same(state);
  const take = (s: GameState): GameState => ({ ...s, player: { ...s.player!, inventory: { ...s.player!.inventory, [id]: itemCount(s.player!, id) - 1 } } });
  const events: SystemEvent[] = [{ kind: 'itemUsed', item: id }];
  switch (id) {
    case 'potion':
      if ((t.boost ?? 1) > 1) return same(state);
      return { state: take({ ...state, today: { ...t, boost: 2 } }), events };
    case 'pass':
      if (!isSealed(t)) return same(state);
      return { state: take({ ...state, today: { ...t, penalty: { ...t.penalty!, done: true } } }), events: [...events, { kind: 'penaltyCleared' }] };
    case 'elixir':
      return { state: take({ ...state, player: { ...p, bonusPoints: (p.bonusPoints ?? 0) + 1 } }), events };
    default:
      return same(state);
  }
}

export function addReward(state: GameState, title: string, cost: number, id = newId('reward')): GameState {
  if ((state.rewards ?? []).some((r) => r.id === id)) return state;
  const c = Math.max(10, Math.min(100_000, Math.round(cost)));
  const r: Reward = { id, title: title.trim().slice(0, 40), cost: c, bought: 0 };
  return { ...state, rewards: [...(state.rewards ?? []), r].slice(0, 30) };
}

export function removeReward(state: GameState, id: string): GameState {
  return { ...state, rewards: (state.rewards ?? []).filter((r) => r.id !== id) };
}

export function buyReward(state: GameState, id: string): Result {
  const p = state.player;
  const r = (state.rewards ?? []).find((x) => x.id === id);
  if (!p || !r || p.gold < r.cost) return same(state);
  const events: SystemEvent[] = [{ kind: 'purchase', title: r.title, cost: r.cost }];
  let s: GameState = {
    ...state,
    rewards: (state.rewards ?? []).map((x) => (x.id === id ? { ...x, bought: x.bought + 1 } : x)),
    player: { ...p, goldSpent: (p.goldSpent ?? 0) + r.cost },
  };
  s = applyXp(s, 0, -r.cost, `Reward: ${r.title}`, events);
  return { state: s, events };
}

// ---------- guild quests ----------
/** Complete (or undo) a guild quest for today. Optional: they don't count toward the Daily Quest clear. */
export function toggleGuildQuest(state: GameState, quest: GuildQuest): Result {
  const t = state.today;
  if (!state.player || !t || isSealed(t)) return same(state);
  const done = t.guildDone ?? {};
  const events: SystemEvent[] = [];
  let s: GameState = state;
  if (!done[quest.id]) {
    const r = TIER_REWARD[quest.tier];
    const xp = Math.round(r.xp * streakMultiplier(state.player.streak) * (t.boost ?? 1));
    s = { ...s, today: { ...t, guildDone: { ...done, [quest.id]: { xp, gold: r.gold, title: quest.title } } } };
    events.push({ kind: 'guildQuest', title: quest.title, xp });
    s = applyXp(s, xp, r.gold, `Guild: ${quest.title}`, events);
    s = applyStatXp(s, quest.stat, xp, events);
    s = { ...s, player: { ...s.player!, guildQuestsDone: (s.player!.guildQuestsDone ?? 0) + 1 } };
  } else {
    const prev = done[quest.id];
    const rest = { ...done };
    delete rest[quest.id];
    s = { ...s, today: { ...t, guildDone: rest } };
    s = applyXp(s, -prev.xp, -prev.gold, `Undo guild: ${prev.title}`, events);
    s = applyStatXp(s, quest.stat, -prev.xp, events);
    s = { ...s, player: { ...s.player!, guildQuestsDone: Math.max(0, (s.player!.guildQuestsDone ?? 0) - 1) } };
  }
  return { state: s, events };
}
