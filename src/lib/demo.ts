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
      questIds: ['pushups', 'read', 'water', 'meditate', 'nophone'],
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
      // 8 levels gained = 24 points, given out by past training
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
