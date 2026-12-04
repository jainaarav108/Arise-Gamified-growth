/**
 * Guest demo: a ready-made hunter so visitors (and judges) can try the app without an account.
 * It only builds a starting save with the normal engine; every rule after that is the real game,
 * run locally on the device (the same as local mode).
 */
import { create } from 'zustand';
import * as E from '../game/engine';
import type { DayRecord, GameState } from '../game/types';
import { useGame } from '../store';
import { ONLINE } from './supabase';

const GUEST_KEY = 'arise-guest';

function readGuest(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

export function buildDemoState(now = new Date()): GameState {
  const base = E.awaken(
    E.EMPTY_STATE,
    {
      name: 'Hunter',
      focus: ['body', 'mind', 'discipline'],
      hardMode: false,
      questIds: [],
      focusStats: ['STR', 'INT'],
      timezone: E.deviceTimezone(),
    },
    now,
  );

  // 12 weeks of history: mostly cleared, a few partial days, two failed ones
  const today = E.dateKey(now, base.player!.timezone);
  const history: Record<string, DayRecord> = {};
  for (let i = 1; i <= 80; i++) {
    const d = E.addDays(today, -i);
    const r = (i * 37) % 11; // deterministic pattern
    if (i <= 6) history[d] = { done: 5, total: 5, cleared: true, penalty: false };
    else if (r === 3 || r === 7) history[d] = { done: 3, total: 5, cleared: false, penalty: false };
    else if (i === 9 || i === 41) history[d] = { done: 1, total: 5, cleared: false, penalty: true };
    else history[d] = { done: 5, total: 5, cleared: true, penalty: false };
  }
  const daysCleared = Object.values(history).filter((h) => h.cleared).length;

  // just short of level 10, so a couple of quests trigger Level Up and the D-Rank promotion
  const level10 = Array.from({ length: 9 }, (_, i) => E.xpForLevel(i + 1)).reduce((a, b) => a + b, 0);
  const totalXp = level10 - 70;

  const p = base.player!;
  const ts = now.getTime();
  return {
    ...base,
    history,
    player: {
      ...p,
      createdAt: ts - 80 * 86_400_000,
      totalXp,
      gold: 720,
      streak: 6,
      bestStreak: 23,
      questsCompleted: 341,
      daysCleared,
      penaltiesTaken: 2,
      // stats already raised by 8 level-ups of past training
      allocated: { STR: 7, AGI: 3, VIT: 5, INT: 6, PER: 3 },
      statXp: { STR: 640, AGI: 180, VIT: 420, INT: 560, PER: 330 },
      // this week so far: mostly strength and reading
      week: { start: E.weekStart(today), statXp: { STR: 160, AGI: 0, VIT: 40, INT: 110, PER: 70 } },
      inventory: { shield: 1, potion: 1 },
    },
    log: [
      { ts: ts - 86_400_000, xp: 55, gold: 25, reason: 'Daily Quest Clear' },
      { ts: ts - 86_400_000 - 600_000, xp: 39, gold: 20, reason: 'No Phone First Hour Awake' },
      { ts: ts - 86_400_000 - 3_600_000, xp: 22, gold: 10, reason: 'Meditate 10 Minutes' },
      { ts: ts - 86_400_000 - 7_200_000, xp: 22, gold: 10, reason: 'Drink 2.5 L of Water' },
      { ts: ts - 86_400_000 - 9_000_000, xp: 39, gold: 20, reason: 'Read 20 Pages' },
      { ts: ts - 86_400_000 - 12_000_000, xp: 39, gold: 20, reason: '50 Push-ups' },
    ],
    // eight weeks of training history for the Track tab
    records: {
      pushups: [22, 24, 25, 27, 28, 30, 31, 33].map((value, i) => ({ value, date: E.addDays(today, -56 + i * 7) })),
      pullups: [3, 4, 4, 5, 6, 7].map((value, i) => ({ value, date: E.addDays(today, -50 + i * 9) })),
      plank: [60, 75, 90, 95, 120].map((value, i) => ({ value, date: E.addDays(today, -49 + i * 11) })),
      run: [2, 3, 3.5, 5].map((value, i) => ({ value, date: E.addDays(today, -45 + i * 13) })),
    },
    gym: {
      custom: [],
      logs: {
        bench: [45, 47.5, 50, 50, 52.5, 55, 55, 57.5, 60].map((weight, i) => ({ weight, reps: i % 3 === 2 ? 5 : 8, sets: 3, date: E.addDays(today, -57 + i * 7) })),
        squat: [60, 65, 70, 70, 75, 80, 85].map((weight, i) => ({ weight, reps: 6, sets: 4, date: E.addDays(today, -54 + i * 8) })),
        deadlift: [80, 90, 95, 100, 110].map((weight, i) => ({ weight, reps: 5, sets: 3, date: E.addDays(today, -52 + i * 12) })),
        latpull: [40, 42.5, 45, 47.5, 50].map((weight, i) => ({ weight, reps: 10, sets: 3, date: E.addDays(today, -40 + i * 9) })),
        curl: [10, 12, 12, 14].map((weight, i) => ({ weight, reps: 10, sets: 3, date: E.addDays(today, -30 + i * 9) })),
      },
    },
    rewards: [
      { id: 'reward-demo1', title: '1 hour of gaming', cost: 150, bought: 4 },
      { id: 'reward-demo2', title: 'Order dessert', cost: 300, bought: 1 },
    ],
  };
}

/** Whether this device is in the guest demo. */
export const useGuest = create<{ guest: boolean }>(() => ({ guest: readGuest() }));

/** Start the guest demo (works with or without a backend). */
export function startDemo() {
  try {
    localStorage.setItem(GUEST_KEY, '1');
  } catch {
    /* private mode: still works for this session */
  }
  useGame.setState({ ...buildDemoState(), events: [], ownerId: null, loaded: true, sync: 'idle' });
  useGuest.setState({ guest: true });
}

/** Leave the demo and wipe its save. */
export function endDemo() {
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
  useGame.setState({ ...E.EMPTY_STATE, events: [], ownerId: null, loaded: !ONLINE });
  useGuest.setState({ guest: false });
}

/** Demo only: roll the save back one day with quests unfinished, so the real engine opens the Penalty Zone. */
export function sendToPenaltyZone() {
  const s = useGame.getState();
  if (!s.today || !s.player) return;
  const yesterday = E.addDays(s.today.date, -1);
  const quests = s.today.quests.map((q) => ({ ...q, done: false }));
  useGame.setState({
    today: { ...s.today, date: yesterday, quests, clearedBonusGiven: false, awarded: {}, bonus: null },
    player: { ...s.player, inventory: { ...s.player.inventory, shield: 0 } },
  });
  useGame.getState().tick();
}
