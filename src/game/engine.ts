/**
 * Arise game engine: every rule lives here as pure functions.
 * The UI calls these and shows the returned SystemEvents. When the Supabase
 * backend arrives, the same rules move into database functions so XP can't be
 * edited from the browser.
 */
import { FOCUS_INFO, PENALTY_QUESTS, QUEST_LIBRARY, TIER_REWARD } from './quests.ts';
import type {
  Assessment,
  DailyQuest,
  TrainingPlan,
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

// ---------- stat growth ----------
const ZERO = (): Record<Stat, number> => ({ STR: 0, AGI: 0, VIT: 0, INT: 0, PER: 0 });
const addStats = (a: Record<Stat, number>, b: Partial<Record<Stat, number>>): Record<Stat, number> => {
  const out = { ...a };
  for (const s of STATS) out[s] = Math.max(0, out[s] + (b[s] ?? 0));
  return out;
};

/** Split n points across the stats in proportion to `weights` (largest remainder; equal if all zero). */
export function splitPoints(n: number, weights: Record<Stat, number>): Partial<Record<Stat, number>> {
  const total = STATS.reduce((a, s) => a + Math.max(0, weights[s] ?? 0), 0);
  const rows = STATS.map((s) => ({ s, v: ((total > 0 ? Math.max(0, weights[s] ?? 0) : 1) / (total > 0 ? total : STATS.length)) * n }));
  const out: Partial<Record<Stat, number>> = {};
  let left = n;
  for (const r of rows) {
    const f = Math.floor(r.v);
    if (f) {
      out[r.s] = f;
      left -= f;
    }
  }
  rows.sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)) || b.v - a.v);
  for (let i = 0; left > 0 && i < rows.length; i++, left--) out[rows[i].s] = (out[rows[i].s] ?? 0) + 1;
  return out;
}

/** The Monday of the player's current game day. */
function currentWeek(state: GameState): string {
  return weekStart(state.today?.date ?? dateKey(new Date(), state.player?.timezone));
}

/** What decides where level-up points go: this week's stat XP, else the training plan, else all-time stat XP. */
export function growthWeights(state: GameState): Record<Stat, number> {
  const p = state.player!;
  const wk = p.week && p.week.start === currentWeek(state) ? p.week.statXp : null;
  if (wk && STATS.some((s) => wk[s] > 0)) return wk;
  if (state.plan?.focus?.length) {
    const w = ZERO();
    for (const st of state.plan.focus) w[st] = 1;
    return w;
  }
  if (state.plan && STATS.some((s) => state.plan!.slots[s] > 0)) return state.plan.slots;
  return p.statXp;
}

function growLevels(state: GameState, player: Player, from: number, to: number) {
  let p = player;
  const total: Partial<Record<Stat, number>> = {};
  const levelGains = { ...(p.levelGains ?? {}) };
  for (let lvl = from + 1; lvl <= to; lvl++) {
    const g = splitPoints(POINTS_PER_LEVEL, growthWeights({ ...state, player: p }));
    p = { ...p, allocated: addStats(p.allocated, g) };
    levelGains[lvl] = g;
    for (const s of STATS) if (g[s]) total[s] = (total[s] ?? 0) + g[s]!;
  }
  return { player: { ...p, levelGains }, gains: total };
}

function shrinkLevels(player: Player, to: number, from: number): Player {
  let p = player;
  const levelGains = { ...(p.levelGains ?? {}) };
  for (let lvl = from; lvl > to; lvl--) {
    let g = levelGains[lvl];
    if (!g) {
      // a level from before automatic growth: take the points back from the biggest stats
      g = {};
      const order = [...STATS].sort((a, b) => p.allocated[b] - p.allocated[a]);
      for (let i = 0; i < POINTS_PER_LEVEL; i++) {
        const s = order[i % order.length];
        if (p.allocated[s] - (g[s] ?? 0) > 0) g[s] = (g[s] ?? 0) + 1;
      }
    }
    const neg: Partial<Record<Stat, number>> = {};
    for (const s of STATS) if (g[s]) neg[s] = -g[s]!;
    p = { ...p, allocated: addStats(p.allocated, neg) };
    delete levelGains[lvl];
  }
  return { ...p, levelGains };
}

// ---------- assessment ----------
/** Reaction test -> 0..3 (a quick tap is around 250 ms). */
export const reactionLevel = (ms: number) => (ms < 270 ? 3 : ms < 330 ? 2 : ms < 420 ? 1 : 0);

/** Body mass index from height (cm) and weight (kg), or null if either is missing. */
export function bmi(heightCm?: number, weightKg?: number): number | null {
  if (!heightCm || !weightKg) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/**
 * Starting stats from the Awakening assessment. Each stat averages its answers (0-3 each)
 * and lands between 5 and 18; body mass index nudges VIT and AGI.
 */
export function scoreAssessment(a: Assessment): Record<Stat, number> {
  const lv = (x: unknown) => (x === undefined || x === null || x === '' ? null : Math.max(0, Math.min(3, Math.round(Number(x) || 0))));
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? v.reduce((n, x) => n + x, 0) / v.length : 0;
  };
  const val = (lvl: number) => Math.round(5 + (lvl / 3) * 13);
  const out: Record<Stat, number> = {
    STR: val(avg([lv(a.pushups), lv(a.pullups), lv(a.strengthDays)])),
    AGI: val(avg([lv(a.run), lv(a.flexibility), lv(a.cardioDays)])),
    VIT: val(avg([lv(a.sleep), lv(a.energy), lv(a.diet), lv(a.water)])),
    INT: val(avg([lv(a.reading), lv(a.math), lv(a.learning)])),
    PER: val(avg([lv(a.screen), reactionLevel(Number(a.reactionMs) || 999), lv(a.focusMins)])),
  };
  const b = bmi(a.heightCm, a.weightKg);
  if (b !== null) {
    if (b >= 18.5 && b < 25) out.VIT += 1;
    else if (b >= 30 || b < 17) {
      out.VIT -= 1;
      out.AGI -= 1;
    }
  }
  for (const st of STATS) out[st] = Math.max(5, Math.min(20, out[st]));
  return out;
}

// ---------- training plan ----------
export const PLAN_MAX_PER_STAT = 4;
export const PLAN_MAX_TOTAL = 8;
export const planTotal = (slots: Record<Stat, number>) => STATS.reduce((n, s) => n + slots[s], 0);

/** Whole numbers, 0-4 per stat, 1-8 in total. */
export function clampSlots(slots: Partial<Record<Stat, number>>): Record<Stat, number> {
  const out = ZERO();
  for (const s of STATS) out[s] = Math.max(0, Math.min(PLAN_MAX_PER_STAT, Math.round(Number(slots[s]) || 0)));
  while (planTotal(out) > PLAN_MAX_TOTAL) {
    const top = [...STATS].sort((a, b) => out[b] - out[a])[0];
    out[top]--;
  }
  if (planTotal(out) === 0) out.STR = 1;
  return out;
}

export const DAILY_QUESTS = 5;
export const FOCUS_SLOTS = 2;
export const MAX_FOCUS = 2;

/** Up to 2 distinct stats. */
export function cleanFocus(focus: unknown): Stat[] {
  if (!Array.isArray(focus)) return [];
  return [...new Set(focus)].filter((x): x is Stat => STATS.includes(x as Stat)).slice(0, MAX_FOCUS);
}

/**
 * A day's quest mix for a focus plan: each focus stat gets 2 quests, and the rest of the 5
 * come from the other stats, which take turns day by day.
 */
export function focusSlots(focus: Stat[], date: string): Record<Stat, number> {
  const f = cleanFocus(focus);
  const slots = ZERO();
  for (const st of f) slots[st] = FOCUS_SLOTS;
  const others = STATS.filter((st) => !f.includes(st)).sort((a, b) => stableHash(date + a) - stableHash(date + b));
  for (let i = 0, left = DAILY_QUESTS - planTotal(slots); left > 0 && others.length; i++, left--) slots[others[i % others.length]]++;
  return slots;
}

/** The quest mix for a given day under a plan (focus plans vary the other stats day to day). */
export function slotsFor(plan: TrainingPlan, date: string): Record<Stat, number> {
  return plan.focus?.length ? focusSlots(plan.focus, date) : plan.slots;
}

/**
 * Choose this week's (or next week's) focus stats. 'now' rebuilds today's list if no quest is done
 * yet; 'next' starts next Monday.
 */
export function setFocus(state: GameState, focus: Stat[], when: 'now' | 'next', now = new Date()): GameState {
  if (!state.player) return state;
  const f = cleanFocus(focus);
  if (!f.length) return state;
  const date = state.today?.date ?? dateKey(now, state.player.timezone);
  if (when === 'next') {
    const wk = addDays(weekStart(date), 7);
    return { ...state, nextPlan: { focus: f, slots: focusSlots(f, wk), week: wk } };
  }
  let s: GameState = { ...state, plan: { focus: f, slots: focusSlots(f, date), week: weekStart(date) } };
  const t = s.today;
  if (t && !t.quests.some((q) => q.done) && !t.clearedBonusGiven) s = { ...s, today: { ...t, quests: rotateQuests(s, t.date, focusSlots(f, t.date)) } };
  return s;
}

/** A first plan from the chosen focus areas and daily time: 3-6 quests, spread over the focus stats. */
export function defaultPlan(focus: Focus[], minutes: number): Record<Stat, number> {
  const total = minutes <= 15 ? 3 : minutes <= 30 ? 4 : minutes <= 60 ? 5 : 6;
  const order: Stat[] = [];
  const map: Record<Focus, Stat[]> = { body: ['STR', 'AGI'], health: ['VIT'], mind: ['INT'], focus: ['PER'], discipline: ['PER', 'VIT'] };
  for (const f of focus) for (const s of map[f] ?? [FOCUS_INFO[f].stat]) if (!order.includes(s)) order.push(s);
  if (!order.length) order.push(...STATS);
  const slots = ZERO();
  for (let i = 0; i < total; i++) slots[order[i % order.length]]++;
  return clampSlots(slots);
}

function slotsFromQuests(state: GameState, ids: string[]): Record<Stat, number> {
  const map = new Map(allTemplates(state).map((t) => [t.id, t]));
  const slots = ZERO();
  for (const id of ids) {
    const t = map.get(id);
    if (t) slots[t.stat]++;
  }
  return slots;
}

/** Small stable hash, so a day's rotation is the same on the phone and the server. */
export function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The day's quests from the plan: the same number per stat every day, different quests within each stat.
 * Yesterday's quests go to the back of the line, so the list changes day to day.
 */
export function rotateQuests(state: GameState, date: string, slots: Record<Stat, number>, keep: DailyQuest[] = []): DailyQuest[] {
  const excluded = new Set(state.excludedQuestIds ?? []);
  const yesterday = new Set(state.today && state.today.date !== date ? state.today.quests.map((q) => q.templateId) : []);
  const out = [...keep];
  for (const s of STATS) {
    const need = slots[s] - keep.filter((q) => q.stat === s).length;
    if (need <= 0) continue;
    const pool = allTemplates(state).filter((t) => t.stat === s && !excluded.has(t.id) && !out.some((q) => q.templateId === t.id));
    pool.sort((a, b) => Number(yesterday.has(a.id)) - Number(yesterday.has(b.id)) || stableHash(date + a.id) - stableHash(date + b.id));
    out.push(...pool.slice(0, need).map(toDaily));
  }
  return out;
}

/** On a new week, next week's plan (if set) takes over; otherwise the plan carries on. */
function rollPlan(state: GameState, date: string): GameState {
  const wk = weekStart(date);
  if (state.nextPlan && state.nextPlan.week <= wk) {
    const { nextPlan, ...rest } = state;
    return { ...rest, plan: { ...nextPlan, week: wk } };
  }
  if (state.plan && state.plan.week !== wk) return { ...state, plan: { ...state.plan, week: wk } };
  return state;
}

/** Sunday, and next week's plan isn't set yet. */
export function needsWeeklyPlan(state: GameState, date = state.today?.date): boolean {
  if (!state.player || !date) return false;
  const [y, m, d] = date.split('-').map(Number);
  const sunday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
  return sunday && state.nextPlan?.week !== addDays(weekStart(date), 7);
}

/**
 * Set the training plan. 'next' starts next Monday. 'now' starts today if no quest is done yet,
 * otherwise tomorrow (today's list stays as it is).
 */
export function setPlan(state: GameState, slots: Partial<Record<Stat, number>>, when: 'now' | 'next', now = new Date()): GameState {
  if (!state.player) return state;
  const clean = clampSlots(slots);
  const date = state.today?.date ?? dateKey(now, state.player.timezone);
  if (when === 'next') return { ...state, nextPlan: { slots: clean, week: addDays(weekStart(date), 7) } };
  let s: GameState = { ...state, plan: { slots: clean, week: weekStart(date) } };
  const t = s.today;
  if (t && !t.quests.some((q) => q.done) && !t.clearedBonusGiven) s = { ...s, today: { ...t, quests: rotateQuests(s, t.date, clean) } };
  return s;
}

/** Turn a quest off (or back on) for the rotation. */
export function toggleExcluded(state: GameState, id: string): GameState {
  const ex = state.excludedQuestIds ?? [];
  return { ...state, excludedQuestIds: ex.includes(id) ? ex.filter((x) => x !== id) : [...ex, id].slice(0, 100) };
}

/**
 * Brings older saves up to date: points left unspent are given out (growth is automatic now),
 * and a training plan is made from the quests they had picked, same number per stat.
 */
export function migrate(state: GameState, date?: string): GameState {
  const p = state.player;
  if (!p) return state;
  let s = state;
  if (p.growth !== 'auto') {
    const n = unspentPoints(p);
    const g = n > 0 ? splitPoints(n, p.statXp) : {};
    s = { ...s, player: { ...p, growth: 'auto', allocated: addStats(p.allocated, g) } };
  }
  if (!s.plan) {
    const slots = slotsFromQuests(s, s.activeQuestIds);
    if (planTotal(slots) > 0) s = { ...s, plan: { slots: clampSlots(slots), week: weekStart(date ?? currentWeek(s)) } };
  }
  return s;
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
  const quests = state.plan
    ? rotateQuests(state, date, slotsFor(state.plan, date))
    : state.activeQuestIds.map((id) => map.get(id)).filter(Boolean).map((t) => toDaily(t!));
  return { date, quests, penalty: penalty ? pickPenalty(date) : null, clearedBonusGiven: false, awarded: {}, bonus: null };
}

// ---------- xp ----------
function applyXp(state: GameState, xp: number, gold: number, reason: string, events: SystemEvent[]): GameState {
  const p = state.player!;
  const before = levelInfo(p.totalXp).level;
  let player: Player = { ...p, totalXp: Math.max(0, p.totalXp + xp), gold: Math.max(0, p.gold + gold) };
  const after = levelInfo(player.totalXp).level;
  if (after > before) {
    let gains: Partial<Record<Stat, number>> | undefined;
    if (player.growth === 'auto') ({ player, gains } = growLevels(state, player, before, after));
    events.push({ kind: 'levelUp', level: after, points: POINTS_PER_LEVEL * (after - before), gains });
    if (rankForLevel(after) !== rankForLevel(before)) events.push({ kind: 'rankUp', rank: rankForLevel(after) });
  } else if (after < before) {
    if (player.growth === 'auto') player = shrinkLevels(player, after, before);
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
  const wk = currentWeek(state);
  const week = p.week?.start === wk ? p.week : { start: wk, statXp: ZERO() };
  const player = {
    ...p,
    statXp: { ...p.statXp, [stat]: Math.max(0, p.statXp[stat] + amount) },
    week: { start: wk, statXp: { ...week.statXp, [stat]: Math.max(0, week.statXp[stat] + amount) } },
  };
  const after = statValue(player, stat);
  if (after > before) events.push({ kind: 'statUp', stat, value: after });
  return { ...state, player };
}

// ---------- actions ----------
export interface AwakenInput {
  name: string;
  focus: Focus[];
  hardMode: boolean;
  /** older clients: a fixed quest list (turned into a plan with the same count per stat) */
  questIds: string[];
  timezone?: string;
  /** the Awakening assessment; sets the starting stats */
  assessment?: Assessment;
  /** quests per stat per day */
  plan?: Partial<Record<Stat, number>>;
  /** this week's focus stats (up to 2): 2 quests a day each, other stats rotate in */
  focusStats?: Stat[];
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
  if (input.assessment) Object.assign(base, scoreAssessment(input.assessment));
  else for (const f of input.focus) for (const s of bonus[f]) base[s] += 2;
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
    growth: 'auto',
    ...(input.assessment?.heightCm || input.assessment?.weightKg || input.assessment?.age
      ? { body: { heightCm: input.assessment.heightCm, weightKg: input.assessment.weightKg, age: input.assessment.age } }
      : {}),
  };
  const date = dateKey(now, input.timezone);
  const { nextPlan: _old, ...prev } = state;
  const base0: GameState = { ...prev, player, activeQuestIds: input.questIds, history: {}, log: [], today: null };
  const focus = cleanFocus(input.focusStats);
  const slots = focus.length ? focusSlots(focus, date) : input.plan ? clampSlots(input.plan) : slotsFromQuests(base0, input.questIds);
  const plan: TrainingPlan | undefined = planTotal(slots) > 0 ? { slots, week: weekStart(date), ...(focus.length ? { focus } : {}) } : undefined;
  const next: GameState = { ...base0, plan };
  return { ...next, today: buildToday(next, date, false) };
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
  state = migrate(state, todayKey);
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

  s = rollPlan(s, todayKey);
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
    s = applyStatXp(s, quest.stat, xp, events);
    s = applyXp(s, xp, quest.gold, quest.title, events);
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
  // with a training plan the day is built by rotation; the list only matters for older clients
  if (t && !t.clearedBonusGiven && !s.plan) {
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
  elixir: { name: 'Stat Elixir', icon: '✧', cost: 400, desc: 'Raises the stat you trained most this week by 1.' },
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
    case 'elixir': {
      const g = p.growth === 'auto' ? splitPoints(1, growthWeights(state)) : {};
      return { state: take({ ...state, player: { ...p, bonusPoints: (p.bonusPoints ?? 0) + 1, allocated: addStats(p.allocated, g) } }), events };
    }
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
    s = applyStatXp(s, quest.stat, xp, events);
    s = applyXp(s, xp, r.gold, `Guild: ${quest.title}`, events);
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

// ---------- guild gates ----------
export interface GateReward {
  id: string;
  title: string;
  xp: number;
  gold: number;
  /** stats of the gate quests this player helped with; the XP trains them evenly */
  stats: Stat[];
}

/** XP and Gold for helping clear a guild Gate. Each Gate pays once. */
export function claimGateReward(state: GameState, gate: GateReward): Result {
  const p = state.player;
  if (!p || (p.claimedGates ?? []).includes(gate.id)) return same(state);
  const events: SystemEvent[] = [{ kind: 'gateCleared', title: gate.title, xp: gate.xp, gold: gate.gold }];
  let s: GameState = { ...state, player: { ...p, claimedGates: [...(p.claimedGates ?? []), gate.id].slice(-60) } };
  const stats = gate.stats.length ? gate.stats : (['STR'] as Stat[]);
  const each = Math.floor(gate.xp / stats.length);
  for (const st of stats) s = applyStatXp(s, st, each, events);
  s = applyXp(s, gate.xp, gate.gold, `Gate cleared: ${gate.title}`, events);
  return { state: s, events };
}
