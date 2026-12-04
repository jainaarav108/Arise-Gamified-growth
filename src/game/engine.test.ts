import { describe, expect, it } from 'vitest';
import {
  EMPTY_STATE,
  awaken,
  clearPenalty,
  levelInfo,
  rankForLevel,
  streakMultiplier,
  tick,
  toggleQuest,
  unspentPoints,
} from './engine.ts';
import type { GameState } from './types.ts';

const day = (d: number, h = 10) => new Date(2026, 0, d, h);

function fresh(hardMode = false): GameState {
  return awaken(EMPTY_STATE, { name: 'Jin', focus: ['body'], hardMode, questIds: ['pushups', 'read'] }, day(1));
}

const ids = (s: GameState) => s.today!.quests.map((q) => q.templateId);
const questXp = (s: GameState) => s.today!.quests.reduce((n, q) => n + q.xp, 0);

function clearAll(s: GameState) {
  let state = s;
  for (const q of state.today!.quests) state = toggleQuest(state, q.templateId).state;
  return state;
}

describe('levels', () => {
  it('derives level from total XP', () => {
    expect(levelInfo(0).level).toBe(1);
    expect(levelInfo(75).level).toBe(2);
    expect(levelInfo(74).level).toBe(1);
  });
  it('maps levels to ranks', () => {
    expect(rankForLevel(1)).toBe('E');
    expect(rankForLevel(10)).toBe('D');
    expect(rankForLevel(70)).toBe('S');
  });
  it('scales streak multiplier', () => {
    expect(streakMultiplier(2)).toBe(1);
    expect(streakMultiplier(7)).toBe(1.25);
    expect(streakMultiplier(30)).toBe(2);
  });
});

describe('daily quests', () => {
  it('clearing all quests gives bonus and +1 streak', () => {
    const s = clearAll(fresh());
    expect(s.player!.streak).toBe(1);
    expect(s.today!.clearedBonusGiven).toBe(true);
    // quest XP + 40 bonus (30 + 5 per quest)
    expect(s.player!.totalXp).toBe(questXp(fresh()) + 40);
    // level-up points are given out automatically
    expect(unspentPoints(s.player!)).toBe(0);
  });

  it('undo restores exactly', () => {
    const start = fresh();
    const [a, b] = ids(start);
    let s = clearAll(start);
    s = toggleQuest(s, b).state;
    expect(s.player!.streak).toBe(0);
    expect(s.player!.totalXp).toBe(start.today!.quests[0].xp);
    s = toggleQuest(s, a).state;
    expect(s.player!.totalXp).toBe(0);
    expect(s.player!.gold).toBe(0);
  });

  it('streak continues across cleared days', () => {
    let s = clearAll(fresh());
    s = tick(s, day(2)).state;
    expect(s.today!.penalty).toBeNull();
    s = clearAll(s);
    expect(s.player!.streak).toBe(2);
  });
});

describe('penalty zone', () => {
  it('failing a day breaks the streak and seals the next day', () => {
    let s = clearAll(fresh());
    s = tick(s, day(2)).state;
    const [a] = ids(s);
    s = toggleQuest(s, a).state; // only half done
    const r = tick(s, day(3));
    const c = ids(r.state)[0];
    expect(r.events[0]).toMatchObject({ kind: 'penalty', brokenStreak: 1 });
    expect(r.state.player!.streak).toBe(0);
    expect(r.state.today!.penalty).not.toBeNull();
    // sealed: quests can't be completed yet
    const blocked = toggleQuest(r.state, c).state;
    expect(blocked.today!.quests.find((q) => q.templateId === c)!.done).toBe(false);
    const freed = clearPenalty(r.state).state;
    expect(toggleQuest(freed, c).state.today!.quests.find((q) => q.templateId === c)!.done).toBe(true);
  });

  it('skipping days counts as failed', () => {
    const s = clearAll(fresh());
    const r = tick(s, day(5));
    expect(r.events[0]).toMatchObject({ kind: 'penalty', missedDays: 3 });
    expect(Object.keys(r.state.history)).toHaveLength(4);
  });

  it('hard mode takes XP, normal mode does not', () => {
    const normal = tick(clearAll(fresh(false)), day(3)).state;
    const hard = tick(clearAll(fresh(true)), day(3)).state;
    const cleared = questXp(fresh()) + 40;
    expect(normal.player!.totalXp).toBe(cleared);
    expect(hard.player!.totalXp).toBeLessThan(cleared);
  });

  it('a new day on the same date does nothing', () => {
    const s = fresh();
    expect(tick(s, day(1, 23)).state).toBe(s);
  });
});

describe('timezones', () => {
  it('uses the player timezone for the day boundary', async () => {
    const { dateKey, weekStart } = await import('./engine.ts');
    // 20:00 UTC on Jan 1 is already Jan 2 in India (UTC+5:30)
    const t = new Date(Date.UTC(2026, 0, 1, 20));
    expect(dateKey(t, 'Asia/Kolkata')).toBe('2026-01-02');
    expect(dateKey(t, 'America/New_York')).toBe('2026-01-01');
    expect(weekStart('2026-11-25')).toBe('2026-11-23');
    expect(weekStart('2026-11-23')).toBe('2026-11-23');
  });
});

describe('shop and items', () => {
  const rich = (s: GameState, gold = 2000): GameState => ({ ...s, player: { ...s.player!, gold } });

  it('buying needs enough gold and deducts it', async () => {
    const E = await import('./engine.ts');
    const poor = E.buyItem(fresh(), 'potion').state;
    expect(poor.player!.inventory?.potion ?? 0).toBe(0);
    const s = E.buyItem(rich(fresh()), 'potion').state;
    expect(s.player!.inventory!.potion).toBe(1);
    expect(s.player!.gold).toBe(1800);
    expect(s.player!.totalXp).toBe(0);
  });

  it('XP Potion doubles quest XP for the day', async () => {
    const E = await import('./engine.ts');
    let s = E.buyItem(rich(fresh()), 'potion').state;
    s = E.useItem(s, 'potion').state;
    expect(s.today!.boost).toBe(2);
    const q = s.today!.quests[0];
    s = toggleQuest(s, q.templateId).state;
    expect(s.player!.totalXp).toBe(q.xp * 2);
    // a second potion can't stack
    s = E.buyItem(s, 'potion').state;
    expect(E.useItem(s, 'potion').state.player!.inventory!.potion).toBe(1);
  });

  it('Streak Shield absorbs a failed day automatically', async () => {
    const E = await import('./engine.ts');
    let s = clearAll(fresh());
    s = E.buyItem(rich(s), 'shield').state;
    const r = tick(s, day(3));
    expect(r.events[0]).toMatchObject({ kind: 'shieldUsed', streak: 1 });
    expect(r.state.player!.streak).toBe(1);
    expect(r.state.today!.penalty).toBeNull();
    expect(r.state.player!.inventory!.shield).toBe(0);
    // next failure is not protected
    expect(tick(r.state, day(5)).events[0]).toMatchObject({ kind: 'penalty' });
  });

  it('Penalty Pass unseals quests; Stat Elixir adds a point', async () => {
    const E = await import('./engine.ts');
    let s = tick(clearAll(fresh()), day(3)).state;
    expect(E.isSealed(s.today)).toBe(true);
    s = E.buyItem(rich(s), 'pass').state;
    s = E.useItem(s, 'pass').state;
    expect(E.isSealed(s.today)).toBe(false);
    const sum = (x: GameState) => Object.values(x.player!.allocated).reduce((m, n) => m + n, 0);
    const before = sum(s);
    s = E.useItem(E.buyItem(s, 'elixir').state, 'elixir').state;
    expect(sum(s)).toBe(before + 1);
    expect(unspentPoints(s.player!)).toBe(0);
  });

  it('custom rewards cost gold and count purchases', async () => {
    const E = await import('./engine.ts');
    let s = E.addReward(rich(fresh(), 600), '1 hour of gaming', 500);
    const id = s.rewards![0].id;
    s = E.buyReward(s, id).state;
    expect(s.player!.gold).toBe(100);
    expect(s.rewards![0].bought).toBe(1);
    expect(E.buyReward(s, id).state.player!.gold).toBe(100); // can't afford again
  });
});

describe('guild quests', () => {
  const gq = { id: 'g1', title: 'Guild: 100 Jumping Jacks', detail: '', stat: 'AGI' as const, tier: 'normal' as const };
  it('gives XP once per day, undo takes it back, does not affect the daily clear', async () => {
    const E = await import('./engine.ts');
    let s = E.toggleGuildQuest(fresh(), gq).state;
    expect(s.player!.totalXp).toBe(35);
    expect(s.player!.guildQuestsDone).toBe(1);
    expect(s.today!.clearedBonusGiven).toBe(false);
    s = E.toggleGuildQuest(s, gq).state;
    expect(s.player!.totalXp).toBe(0);
    s = E.toggleGuildQuest(s, gq).state;
    s = tick(s, day(2)).state;
    expect(s.today!.guildDone ?? {}).toEqual({});
  });
});

describe('ids made on the device', () => {
  it('are accepted by the server check and reused as-is', async () => {
    const E = await import('./engine.ts');
    const id = E.newId('reward');
    expect(E.validId(id, 'reward')).toBe(true);
    expect(E.validId('reward-<script>', 'reward')).toBe(false);
    expect(E.validId(id, 'custom')).toBe(false);
    const s = E.addReward(fresh(), 'Movie night', 300, id);
    expect(s.rewards![0].id).toBe(id);
    expect(E.addReward(s, 'dup', 300, id).rewards).toHaveLength(1);
  });
});

describe('training plan and rotating quests', () => {
  it('keeps the count per stat every day but changes the quests', async () => {
    const E = await import('./engine.ts');
    let s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: ['body'], hardMode: false, questIds: [], plan: { STR: 2, INT: 1 } }, day(1));
    const perStat = (x: GameState) => x.today!.quests.reduce<Record<string, number>>((m, q) => ((m[q.stat] = (m[q.stat] ?? 0) + 1), m), {});
    expect(perStat(s)).toEqual({ STR: 2, INT: 1 });
    const seen = new Set(ids(s));
    for (let d = 2; d <= 4; d++) {
      s = tick(clearAll(s), day(d)).state;
      expect(perStat(s)).toEqual({ STR: 2, INT: 1 });
      ids(s).forEach((id) => seen.add(id));
    }
    // over four days the quests are not always the same three
    expect(seen.size).toBeGreaterThan(3);
  });

  it('turns an old fixed quest list into a plan with the same count per stat', async () => {
    const E = await import('./engine.ts');
    const s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: ['pushups', 'squats', 'read'] }, day(1));
    expect(s.plan!.slots).toEqual({ STR: 2, AGI: 0, VIT: 0, INT: 1, PER: 0 });
  });

  it('the plan for next week starts on Monday, and Sunday asks for it', async () => {
    const E = await import('./engine.ts');
    // Jan 4 2026 is a Sunday, Jan 5 a Monday
    let s = tick(fresh(), day(4)).state;
    expect(E.needsWeeklyPlan(s)).toBe(true);
    s = E.setPlan(s, { VIT: 3 }, 'next');
    expect(E.needsWeeklyPlan(s)).toBe(false);
    expect(s.plan!.slots.VIT).toBe(0);
    s = tick(s, day(5)).state;
    expect(s.plan!.slots).toEqual({ STR: 0, AGI: 0, VIT: 3, INT: 0, PER: 0 });
    expect(s.today!.quests.every((q) => q.stat === 'VIT')).toBe(true);
    expect(s.nextPlan).toBeUndefined();
  });

  it('a plan set now replaces today only while nothing is done', async () => {
    const E = await import('./engine.ts');
    const s = E.setPlan(fresh(), { PER: 2 }, 'now');
    expect(s.today!.quests.map((q) => q.stat)).toEqual(['PER', 'PER']);
    const started = toggleQuest(fresh(), ids(fresh())[0]).state;
    expect(ids(E.setPlan(started, { PER: 2 }, 'now'))).toEqual(ids(started));
  });

  it('excluded quests never rotate in', async () => {
    const E = await import('./engine.ts');
    let s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: [], plan: { AGI: 1 } }, day(1));
    for (const id of ['run', 'sprints', 'cycle', 'jumprope', 'stairs', 'stretch']) s = E.toggleExcluded(s, id);
    s = tick(s, day(2)).state;
    expect(ids(s)).toEqual(['steps']);
  });

  it('limits a plan to 0-4 per stat and 8 in total', async () => {
    const E = await import('./engine.ts');
    const c = E.clampSlots({ STR: 9, AGI: 4, VIT: 4 });
    expect(c.STR).toBeLessThanOrEqual(4);
    expect(E.planTotal(c)).toBe(8);
    expect(E.planTotal(E.clampSlots({}))).toBe(1);
  });
});

describe('assessment', () => {
  it('turns answers into starting stats between 5 and 18', async () => {
    const E = await import('./engine.ts');
    const low = E.scoreAssessment({ pushups: 0, run: 0, sleep: 0, energy: 0, reading: 0, math: 0, reactionMs: 900, screen: 0 });
    const high = E.scoreAssessment({ pushups: 3, run: 3, sleep: 3, energy: 3, reading: 3, math: 3, reactionMs: 200, screen: 3 });
    expect(Object.values(low).every((v) => v === 5)).toBe(true);
    expect(Object.values(high).every((v) => v === 18)).toBe(true);
    const s = E.awaken(
      EMPTY_STATE,
      { name: 'Jin', focus: [], hardMode: false, questIds: [], plan: { STR: 1 }, assessment: { pushups: 3, run: 1, sleep: 2, energy: 2, reading: 0, math: 2, reactionMs: 300, screen: 1 } },
      day(1),
    );
    expect(s.player!.baseStats).toEqual({ STR: 18, AGI: 9, VIT: 14, INT: 9, PER: 12 });
  });

  it('uses every answer of a domain and the body measurements', async () => {
    const E = await import('./engine.ts');
    const base = { pushups: 2, pullups: 0, strengthDays: 1, run: 2, flexibility: 2, cardioDays: 2, sleep: 3, energy: 2, diet: 2, water: 1, reading: 3, math: 3, learning: 3, screen: 1, reactionMs: 380, focusMins: 1 };
    const fit = E.scoreAssessment({ ...base, heightCm: 175, weightKg: 70, age: 20 });
    const heavy = E.scoreAssessment({ ...base, heightCm: 175, weightKg: 110, age: 20 });
    expect(fit.STR).toBe(9); // (2 + 0 + 1) / 3 = 1
    expect(fit.INT).toBe(18);
    expect(fit.VIT).toBe(heavy.VIT + 2); // healthy BMI +1, BMI 30+ -1
    expect(heavy.AGI).toBe(fit.AGI - 1);
    expect(E.bmi(175, 70)).toBe(22.9);
    const s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: [], focusStats: ['STR'], assessment: { ...base, heightCm: 175, weightKg: 70, age: 20 } }, day(1));
    expect(s.player!.body).toEqual({ heightCm: 175, weightKg: 70, age: 20 });
  });
});

describe('automatic stat growth', () => {
  it('splits level-up points by the XP each stat earned this week, and a level-down takes them back', async () => {
    const E = await import('./engine.ts');
    let s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: [], plan: { STR: 3 } }, day(1));
    s = clearAll(s);
    // all XP this week went to STR, so every level-up point (3 per level) goes to STR
    const gained = levelInfo(s.player!.totalXp).level - 1;
    expect(gained).toBeGreaterThan(0);
    expect(s.player!.allocated).toEqual({ STR: 3 * gained, AGI: 0, VIT: 0, INT: 0, PER: 0 });
    // undo everything: the level is lost and so are its points
    for (const q of [...s.today!.quests].reverse()) s = toggleQuest(s, q.templateId).state;
    expect(s.player!.totalXp).toBe(0);
    expect(s.player!.allocated).toEqual({ STR: 0, AGI: 0, VIT: 0, INT: 0, PER: 0 });
  });

  it('mixed training splits the points', async () => {
    const E = await import('./engine.ts');
    expect(E.splitPoints(3, { STR: 200, AGI: 100, VIT: 0, INT: 0, PER: 0 })).toEqual({ STR: 2, AGI: 1 });
    expect(E.splitPoints(3, { STR: 0, AGI: 0, VIT: 0, INT: 0, PER: 0 })).toEqual({ STR: 1, AGI: 1, VIT: 1 });
  });

  it('older saves get their unspent points given out once', async () => {
    const E = await import('./engine.ts');
    const old = fresh();
    const legacy: GameState = { ...old, player: { ...old.player!, growth: undefined, totalXp: 200, statXp: { STR: 90, AGI: 0, VIT: 0, INT: 30, PER: 0 } } };
    expect(unspentPoints(legacy.player!)).toBe(6);
    const m = E.migrate(legacy);
    expect(m.player!.growth).toBe('auto');
    expect(unspentPoints(m.player!)).toBe(0);
    expect(m.player!.allocated.STR).toBeGreaterThan(m.player!.allocated.INT);
    expect(E.migrate(m)).toBe(m);
  });
});

describe('guild gates', () => {
  it('pays a cleared Gate once', async () => {
    const E = await import('./engine.ts');
    const gate = { id: 'gate-1', title: 'Gate of Ash', xp: 120, gold: 60, stats: ['AGI', 'STR'] as ('AGI' | 'STR')[] };
    let s = E.claimGateReward(fresh(), gate).state;
    expect(s.player!.totalXp).toBe(120);
    expect(s.player!.gold).toBe(60);
    expect(s.player!.statXp.AGI).toBe(60);
    s = E.claimGateReward(s, gate).state;
    expect(s.player!.totalXp).toBe(120);
  });
});

describe('gate design', () => {
  it('opens on two days a week and scales targets with active members', async () => {
    const G = await import('./gates.ts');
    const [a, b] = G.gateDays('guild-1', '2026-01-05');
    expect(a).not.toBe(b);
    let count = 0;
    for (let i = 0; i < 7; i++) if (G.isGateDay('guild-1', `2026-01-${String(5 + i).padStart(2, '0')}`)) count++;
    expect(count).toBe(2);
    const one = G.designGate('guild-1', '2026-01-06', 1, 12);
    const three = G.designGate('guild-1', '2026-01-06', 3, 12);
    expect(one.quests).toHaveLength(3);
    expect(new Set(one.quests.map((q) => q.stat)).size).toBe(3);
    expect(three.quests[0].target).toBeGreaterThanOrEqual(one.quests[0].target * 3 - one.quests[0].step);
    expect(three.quests.every((q) => q.target % q.step === 0)).toBe(true);
    expect(one.rank).toBe('D');
  });
});

describe('focus plans', () => {
  it('gives each focus stat 2 quests a day and fills the rest from the other stats, which change daily', async () => {
    const E = await import('./engine.ts');
    let s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: [], focusStats: ['STR', 'INT'] }, day(1));
    expect(s.plan!.focus).toEqual(['STR', 'INT']);
    const others = new Set<string>();
    for (let d = 1; d <= 6; d++) {
      if (d > 1) s = tick(clearAll(s), day(d)).state;
      const qs = s.today!.quests;
      expect(qs).toHaveLength(5);
      expect(qs.filter((q) => q.stat === 'STR')).toHaveLength(2);
      expect(qs.filter((q) => q.stat === 'INT')).toHaveLength(2);
      qs.filter((q) => q.stat !== 'STR' && q.stat !== 'INT').forEach((q) => others.add(q.stat));
    }
    // over the week the non-focus quest is not always the same stat
    expect(others.size).toBeGreaterThan(1);
  });

  it('allows at most 2 focus stats', async () => {
    const E = await import('./engine.ts');
    expect(E.cleanFocus(['STR', 'AGI', 'VIT'])).toEqual(['STR', 'AGI']);
    expect(E.cleanFocus(['STR', 'STR', 'nope'])).toEqual(['STR']);
    const one = E.focusSlots(['PER'], '2026-01-01');
    expect(one.PER).toBe(2);
    expect(E.planTotal(one)).toBe(5);
  });

  it('next week focus starts on Monday; level-ups favour the focus until stats are trained', async () => {
    const E = await import('./engine.ts');
    let s = E.awaken(EMPTY_STATE, { name: 'Jin', focus: [], hardMode: false, questIds: [], focusStats: ['STR'] }, day(4));
    s = E.setFocus(s, ['VIT', 'AGI'], 'next');
    expect(s.plan!.focus).toEqual(['STR']);
    s = tick(s, day(5)).state;
    expect(s.plan!.focus).toEqual(['VIT', 'AGI']);
    expect(s.today!.quests.filter((q) => q.stat === 'VIT')).toHaveLength(2);
    expect(E.growthWeights(s)).toEqual({ STR: 0, AGI: 1, VIT: 1, INT: 0, PER: 0 });
  });
});

describe('track', () => {
  it('logs personal records and finds the best', async () => {
    const T = await import('./track.ts');
    let s = fresh();
    s = T.logRecord(s, 'pushups', 25, '2026-01-01');
    s = T.logRecord(s, 'pushups', 32, '2026-01-08');
    s = T.logRecord(s, 'pushups', 30, '2026-01-15');
    expect(T.bestRecord(s, 'pushups')).toEqual({ value: 32, date: '2026-01-08' });
    expect(T.logRecord(s, 'pushups', -3, '2026-01-16')).toBe(s);
    expect(T.logRecord(s, 'nope', 3, '2026-01-16')).toBe(s);
    s = T.addCustomRecord(s, 'Burpees in 1 min', 'reps', 'rec-abc1');
    s = T.logRecord(s, 'rec-abc1', 18, '2026-01-16');
    expect(T.bestRecord(s, 'rec-abc1')!.value).toBe(18);
  });

  it('logs gym sessions, custom exercises and a per-day chart series', async () => {
    const T = await import('./track.ts');
    let s = fresh();
    s = T.logGym(s, 'bench', { weight: 60, reps: 8, sets: 3 }, '2026-01-01');
    s = T.logGym(s, 'bench', { weight: 65, reps: 5, sets: 3 }, '2026-01-01');
    s = T.logGym(s, 'bench', { weight: 62.5, reps: 8, sets: 4 }, '2026-01-05');
    expect(T.gymSeries(s.gym!.logs.bench)).toEqual([
      { date: '2026-01-01', value: 65 },
      { date: '2026-01-05', value: 62.5 },
    ]);
    expect(T.logGym(s, 'bench', { weight: 60, reps: 0, sets: 3 }, '2026-01-06')).toBe(s);
    s = T.addGymExercise(s, 'Cable Crossover', 'Chest', 'gym-abc1');
    expect(T.addGymExercise(s, 'cable crossover', 'Chest', 'gym-xyz1')).toBe(s);
    s = T.logGym(s, 'gym-abc1', { weight: 20, reps: 12, sets: 3 }, '2026-01-06');
    expect(s.gym!.logs['gym-abc1']).toHaveLength(1);
    s = T.removeGymEntry(s, 'bench', 0);
    expect(s.gym!.logs.bench).toHaveLength(2);
  });
});
