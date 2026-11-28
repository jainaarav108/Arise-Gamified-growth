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
    // 35 + 35 quest XP + 40 bonus
    expect(s.player!.totalXp).toBe(110);
    expect(unspentPoints(s.player!)).toBe(3);
  });

  it('undo restores exactly', () => {
    const start = fresh();
    let s = clearAll(start);
    s = toggleQuest(s, 'read').state;
    expect(s.player!.streak).toBe(0);
    expect(s.player!.totalXp).toBe(35);
    s = toggleQuest(s, 'pushups').state;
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
    s = toggleQuest(s, 'pushups').state; // only half done
    const r = tick(s, day(3));
    expect(r.events[0]).toMatchObject({ kind: 'penalty', brokenStreak: 1 });
    expect(r.state.player!.streak).toBe(0);
    expect(r.state.today!.penalty).not.toBeNull();
    // sealed: quests can't be completed yet
    const blocked = toggleQuest(r.state, 'read').state;
    expect(blocked.today!.quests.find((q) => q.templateId === 'read')!.done).toBe(false);
    const freed = clearPenalty(r.state).state;
    expect(toggleQuest(freed, 'read').state.today!.quests.find((q) => q.templateId === 'read')!.done).toBe(true);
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
    expect(normal.player!.totalXp).toBe(110);
    expect(hard.player!.totalXp).toBeLessThan(110);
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
    s = toggleQuest(s, 'pushups').state;
    expect(s.player!.totalXp).toBe(70);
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
    const before = unspentPoints(s.player!);
    s = E.useItem(E.buyItem(s, 'elixir').state, 'elixir').state;
    expect(unspentPoints(s.player!)).toBe(before + 1);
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
