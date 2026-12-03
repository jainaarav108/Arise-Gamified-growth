import { useCallback, useEffect, useRef, useState } from 'react';
import { addDays, dateKey, levelInfo } from '../game/engine';
import { GATE_HOURS, designGate, nextGateDay } from '../game/gates';
import type { Rank, Stat } from '../game/types';
import { useGame } from '../store';
import { useGuest } from './demo';
import { supabase } from './supabase';

export interface GateRow {
  id: string;
  title: string;
  rank: Rank;
  opens_at: string;
  closes_at: string;
  members: number;
  status: 'open' | 'cleared' | 'failed';
  reward_xp: number;
  reward_gold: number;
}
export interface GateQuestRow {
  id: string;
  position: number;
  title: string;
  unit: string;
  stat: Stat;
  step: number;
  target: number;
  progress: number;
}
export interface ContributionRow {
  quest_id: string;
  player_id: string;
  name: string;
  amount: number;
}
export interface GateView {
  gate: GateRow | null;
  quests: GateQuestRow[];
  contributions: ContributionRow[];
  claimable: boolean;
  claimed: boolean;
  next: string | null;
}

const EMPTY: GateView = { gate: null, quests: [], contributions: [], claimable: false, claimed: false, next: null };
const DEMO_KEY = 'arise-demo-gate';
const ME = 'me';

/** A Gate for the guest demo: real Gate design, three sample guildmates who already chipped in. */
function demoGate(level: number): GateView {
  const today = dateKey();
  const plan = designGate('demo-guild', today, 4, level + 2);
  const opens = new Date();
  opens.setHours(opens.getHours() - 9);
  const gate: GateRow = {
    id: `demo-${today}`,
    title: plan.title,
    rank: plan.rank,
    opens_at: opens.toISOString(),
    closes_at: new Date(opens.getTime() + GATE_HOURS * 3_600_000).toISOString(),
    members: plan.members,
    status: 'open',
    reward_xp: plan.reward_xp,
    reward_gold: plan.reward_gold,
  };
  const quests = plan.quests.map((q) => ({ ...q, id: `demo-q${q.position}`, progress: 0 }));
  const contributions: ContributionRow[] = [];
  const share = [0.34, 0.22, 0.16];
  ['Kai', 'Riya', 'Arjun'].forEach((name, i) =>
    quests.forEach((q, j) => {
      const amount = Math.floor((q.target * share[(i + j) % 3]) / q.step) * q.step;
      if (amount > 0) contributions.push({ quest_id: q.id, player_id: `demo-${name}`, name, amount });
    }),
  );
  for (const q of quests) q.progress = contributions.filter((c) => c.quest_id === q.id).reduce((n, c) => n + c.amount, 0);
  return { gate, quests, contributions, claimable: false, claimed: false, next: nextGateDay('demo-guild', addDays(today, 3)) };
}

function readDemo(level: number): GateView {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    const v = raw ? (JSON.parse(raw) as GateView) : null;
    if (v?.gate?.id === `demo-${dateKey()}`) return v;
  } catch {
    /* fall through */
  }
  return demoGate(level);
}

/** The guild's Gate, kept live, plus actions to add effort and claim the reward. */
export function useGate() {
  const me = useGame((s) => s.ownerId);
  const player = useGame((s) => s.player);
  const claimedGates = useGame((s) => s.player?.claimedGates);
  const claimGate = useGame((s) => s.claimGate);
  const guest = useGuest((s) => s.guest);
  const [view, setView] = useState<GateView | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const level = player ? levelInfo(player.totalXp).level : 1;

  const load = useCallback(async () => {
    if (guest || !supabase || !me) {
      if (guest) setView(readDemo(level));
      else setView(EMPTY);
      return;
    }
    const { data, error: err } = await supabase.functions.invoke('game', { body: { action: 'gate' } });
    if (err) {
      setError('Could not load the Gate');
      return;
    }
    setError(null);
    setView({ ...EMPTY, ...(data as Partial<GateView>) });
  }, [guest, me, level]);

  useEffect(() => {
    void load();
  }, [load]);

  // live: refresh when anyone in the guild adds effort or the Gate changes
  useEffect(() => {
    if (guest || !supabase || !me) return;
    const refresh = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(), 400);
    };
    const ch = supabase
      .channel(`gate-${me}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gate_quests' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gate_contributions' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gates' }, refresh)
      .subscribe();
    return () => {
      clearTimeout(timer.current);
      void supabase!.removeChannel(ch);
    };
  }, [guest, me, load]);

  /** Add (or take back) effort on one Gate quest. */
  const contribute = useCallback(
    async (questId: string, delta: number) => {
      if (!view?.gate || view.gate.status !== 'open') return;
      const uid = guest ? ME : me;
      if (!uid) return;
      const mine = view.contributions.find((c) => c.quest_id === questId && c.player_id === uid)?.amount ?? 0;
      const applied = Math.max(delta, -mine);
      if (!applied) return;
      // instant on screen
      const contributions = mine
        ? view.contributions.map((c) => (c.quest_id === questId && c.player_id === uid ? { ...c, amount: c.amount + applied } : c))
        : [...view.contributions, { quest_id: questId, player_id: uid, name: player?.name ?? 'You', amount: applied }];
      const quests = view.quests.map((q) => (q.id === questId ? { ...q, progress: Math.max(0, q.progress + applied) } : q));
      const cleared = quests.every((q) => q.progress >= q.target);
      const next: GateView = {
        ...view,
        quests,
        contributions,
        gate: cleared ? { ...view.gate, status: 'cleared' } : view.gate,
        claimable: cleared && contributions.some((c) => c.player_id === uid && c.amount > 0) && !(claimedGates ?? []).includes(view.gate.id),
      };
      setView(next);
      if (guest) {
        try {
          localStorage.setItem(DEMO_KEY, JSON.stringify(next));
        } catch {
          /* demo only */
        }
        return;
      }
      const { error: err } = await supabase!.rpc('contribute_gate', { q_id: questId, delta: applied });
      if (err) setError(err.message);
      void load();
    },
    [view, guest, me, player?.name, claimedGates, load],
  );

  /** Collect the XP and Gold for a cleared Gate (once). */
  const claim = useCallback(() => {
    if (!view?.gate || view.gate.status !== 'cleared') return;
    const uid = guest ? ME : me;
    const stats = [...new Set(view.contributions.filter((c) => c.player_id === uid && c.amount > 0).map((c) => view.quests.find((q) => q.id === c.quest_id)!.stat))];
    claimGate({ id: view.gate.id, title: view.gate.title, xp: view.gate.reward_xp, gold: view.gate.reward_gold, stats });
    const next = { ...view, claimable: false, claimed: true };
    setView(next);
    if (guest)
      try {
        localStorage.setItem(DEMO_KEY, JSON.stringify(next));
      } catch {
        /* demo only */
      }
  }, [view, guest, me, claimGate]);

  return { view, error, contribute, claim, me: guest ? ME : me, reload: load };
}
