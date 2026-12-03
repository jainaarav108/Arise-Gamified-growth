import { PLAN_MAX_PER_STAT, PLAN_MAX_TOTAL, planTotal } from '../game/engine';
import { STATS, type Stat } from '../game/types';
import { sfx } from '../fx';
import { STAT_INFO } from './ui';

/** Quests per stat per day: one row per stat with − / +. */
export function PlanEditor({ slots, onChange }: { slots: Record<Stat, number>; onChange: (s: Record<Stat, number>) => void }) {
  const total = planTotal(slots);
  const set = (s: Stat, d: number) => {
    const n = slots[s] + d;
    if (n < 0 || n > PLAN_MAX_PER_STAT || total + d > PLAN_MAX_TOTAL || total + d < 1) return;
    sfx.tap();
    onChange({ ...slots, [s]: n });
  };
  return (
    <div>
      <ul className="space-y-1.5">
        {STATS.map((s) => {
          const info = STAT_INFO[s];
          return (
            <li key={s} className="flex items-center gap-3 rounded-[6px] bg-raised p-2 pl-3">
              <span className={info.color}>{info.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-sm font-bold tracking-wider text-white">{s}</span>
                <span className="block text-xs text-dim">{info.name}</span>
              </span>
              <button
                aria-label={`One less ${s} quest`}
                onClick={() => set(s, -1)}
                disabled={slots[s] === 0 || total === 1}
                className="grid h-10 w-10 place-items-center rounded-[6px] bg-void text-xl text-ink ring-1 ring-white/10 transition active:scale-90 disabled:opacity-30"
              >
                −
              </button>
              <span className="num w-6 text-center text-lg font-bold text-white">{slots[s]}</span>
              <button
                aria-label={`One more ${s} quest`}
                onClick={() => set(s, 1)}
                disabled={slots[s] === PLAN_MAX_PER_STAT || total === PLAN_MAX_TOTAL}
                className="grid h-10 w-10 place-items-center rounded-[6px] bg-glow/10 text-xl text-glow ring-1 ring-glow/40 transition active:scale-90 disabled:opacity-30"
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex justify-between text-sm text-dim">
        <span>Quests a day</span>
        <span className="num font-bold text-ink">
          {total} / {PLAN_MAX_TOTAL}
        </span>
      </p>
    </div>
  );
}
