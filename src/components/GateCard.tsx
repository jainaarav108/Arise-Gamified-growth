import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { sfx } from '../fx';
import type { GateView } from '../lib/useGate';
import { Icon } from './icons';
import { RANK_HEX, RankBadge, STAT_INFO } from './ui';

function useCountdown(to?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!to) return '';
  const ms = Math.max(0, new Date(to).getTime() - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const day = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString([], { weekday: 'long' });

export function GateCard({ view, me, onContribute, onClaim }: { view: GateView; me: string | null; onContribute: (questId: string, delta: number) => void; onClaim: () => void }) {
  const g = view.gate;
  const left = useCountdown(g?.closes_at);

  if (!g) {
    return (
      <section className="sys-window p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-[8px] bg-white/[0.05] text-dim ring-1 ring-white/10">
            <Icon name="lock" size={20} />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-white">No Gate open</h2>
            <p className="text-sm text-dim">{view.next ? `The next Gate appears ${day(view.next)}. Gates open twice a week.` : 'Gates open twice a week.'}</p>
          </div>
        </div>
      </section>
    );
  }

  const c = RANK_HEX[g.rank];
  const done = view.quests.filter((q) => q.progress >= q.target).length;
  const status = g.status;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-[14px] p-4"
      style={{
        background: status === 'failed' ? '#120d10' : `linear-gradient(150deg, ${c}22, #0e131b 45%, #0b0f16)`,
        boxShadow: `inset 0 0 0 1px ${status === 'cleared' ? '#3ddc9788' : status === 'failed' ? 'rgba(255,61,90,.35)' : `${c}66`}`,
      }}
    >
      {status === 'open' && (
        <motion.div
          className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-2xl"
          style={{ background: `${c}33` }}
          animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 3.2, repeat: Infinity }}
        />
      )}
      <div className="relative flex items-center gap-3">
        <RankBadge rank={g.rank} size="md" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[10px] font-semibold uppercase tracking-[0.3em]" style={{ color: status === 'cleared' ? '#3ddc97' : status === 'failed' ? '#ff3d5a' : c }}>
            {status === 'open' ? 'Gate open' : status === 'cleared' ? 'Gate cleared' : 'Gate closed'}
          </p>
          <h2 className="truncate font-display text-lg font-bold text-white">{g.title}</h2>
        </div>
        {status === 'open' && (
          <div className="text-right">
            <div className="num text-sm font-bold text-ink">{left}</div>
            <div className="font-display text-[9px] font-semibold uppercase tracking-[0.18em] text-dim">closes in</div>
          </div>
        )}
      </div>
      <p className="relative mt-2 text-sm text-dim">
        Sized for {g.members} active hunter{g.members === 1 ? '' : 's'}. Clear all 3 together: <span className="text-gold">+{g.reward_xp} XP, +{g.reward_gold} Gold</span> each.
      </p>

      <ul className="relative mt-3 space-y-2.5">
        {view.quests.map((q) => {
          const mine = view.contributions.find((x) => x.quest_id === q.id && x.player_id === me)?.amount ?? 0;
          const others = view.contributions.filter((x) => x.quest_id === q.id && x.amount > 0).sort((a, b) => b.amount - a.amount);
          const pct = Math.min(100, (q.progress / q.target) * 100);
          const full = q.progress >= q.target;
          const info = STAT_INFO[q.stat];
          return (
            <li key={q.id} className="rounded-[8px] bg-void/50 p-3 ring-1 ring-white/[0.06]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-tight text-white">{q.title}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-dim">
                    <span className={`inline-flex items-center gap-1 font-display font-semibold ${info.color}`}>
                      {info.icon} {q.stat}
                    </span>
                    {others.length ? <span className="truncate">{others.slice(0, 3).map((o) => `${o.player_id === me ? 'You' : o.name} ${o.amount}`).join(' · ')}</span> : <span>No one yet. Be first.</span>}
                  </p>
                </div>
                <span className={`num shrink-0 text-sm font-bold ${full ? 'text-mana' : 'text-ink'}`}>
                  {Math.min(q.progress, q.target)}/{q.target} {q.unit}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div className="h-full rounded-full" style={{ background: full ? '#3ddc97' : info.hex }} initial={false} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
              </div>
              {status === 'open' && (
                <div className="mt-2.5 flex items-center justify-end gap-2">
                  <span className="mr-auto text-xs text-dim">
                    You: <span className="num font-bold text-ink">{mine}</span> {q.unit}
                  </span>
                  <button
                    aria-label={`Take back ${q.step} ${q.unit}`}
                    disabled={mine <= 0}
                    onClick={() => (sfx.undo(), onContribute(q.id, -q.step))}
                    className="grid h-10 w-11 place-items-center rounded-[6px] bg-white/[0.05] text-lg text-ink ring-1 ring-white/10 transition active:scale-90 disabled:opacity-30"
                  >
                    −
                  </button>
                  <button
                    aria-label={`Add ${q.step} ${q.unit}`}
                    onClick={() => (sfx.complete(), onContribute(q.id, q.step))}
                    className="inline-flex h-10 items-center gap-1 rounded-[6px] px-3 font-display text-sm font-bold text-void transition active:scale-95"
                    style={{ background: info.hex }}
                  >
                    + {q.step} {q.unit}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {status === 'cleared' && (
        <div className="relative mt-3">
          {view.claimable ? (
            <button className="btn-solid w-full !bg-mana" onClick={() => (sfx.shimmer(), onClaim())}>
              Claim +{g.reward_xp} XP · +{g.reward_gold} Gold
            </button>
          ) : (
            <p className="flex items-center gap-2 text-sm text-mana">
              <Icon name="check" size={16} /> {view.claimed ? 'Reward claimed.' : 'Cleared by your guild.'} {view.next ? `Next Gate: ${day(view.next)}.` : ''}
            </p>
          )}
        </div>
      )}
      {status === 'failed' && (
        <p className="relative mt-3 text-sm text-rose-300/80">
          The Gate closed with {done}/3 cleared. {view.next ? `The next one appears ${day(view.next)}.` : ''}
        </p>
      )}
    </motion.section>
  );
}
