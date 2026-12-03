import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { addDays, clampSlots, dateKey, weekStart } from '../game/engine';
import { STATS, type Stat } from '../game/types';
import { sfx } from '../fx';
import { useGame } from '../store';
import { Icon } from './icons';
import { PlanEditor } from './PlanEditor';
import { STAT_INFO, SystemWindow } from './ui';

const fmt = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

function Summary({ slots }: { slots: Record<Stat, number> }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {STATS.filter((s) => slots[s] > 0).map((s) => (
        <span key={s} className={`pill bg-white/[0.06] ring-1 ring-white/10 ${STAT_INFO[s].color}`}>
          {slots[s]}× {s}
        </span>
      ))}
    </span>
  );
}

/** This week's plan, next week's (if set), and an editor for either. */
export function WeeklyPlanCard({ startOpen = false, onSaved }: { startOpen?: boolean; onSaved?: () => void }) {
  const plan = useGame((s) => s.plan);
  const nextPlan = useGame((s) => s.nextPlan);
  const today = useGame((s) => s.today);
  const setPlan = useGame((s) => s.setPlan);
  const date = today?.date ?? dateKey();
  const nextMonday = addDays(weekStart(date), 7);
  const startedToday = !!today?.quests.some((q) => q.done);
  const [editing, setEditing] = useState(startOpen);
  const [draft, setDraft] = useState<Record<Stat, number>>(() => clampSlots(nextPlan?.slots ?? plan?.slots ?? { STR: 1, INT: 1 }));

  const save = (when: 'now' | 'next') => {
    sfx.allocate();
    setPlan(draft, when);
    setEditing(false);
    onSaved?.();
  };

  return (
    <SystemWindow title="Training plan" right={<span className="pill bg-glow/10 text-glow ring-1 ring-glow/25">Weekly</span>}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-dim">This week</span>
          {plan ? <Summary slots={plan.slots} /> : <span className="text-sm text-dim">Not set</span>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-dim">From {fmt(nextMonday)}</span>
          {nextPlan ? <Summary slots={nextPlan.slots} /> : <span className="text-sm text-dim">Same as this week</span>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div key="ed" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-4">
              <PlanEditor slots={draft} onChange={setDraft} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn" onClick={() => save('now')}>
                  {startedToday ? 'From tomorrow' : 'From today'}
                </button>
                <button className="btn-solid" onClick={() => save('next')}>
                  Next week
                </button>
              </div>
              <p className="mt-2 text-xs text-dim">Quests change every day; how many you get of each stat stays as planned.</p>
            </div>
          </motion.div>
        ) : (
          <motion.div key="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <button className="btn mt-4 w-full" onClick={() => (sfx.tap(), setEditing(true))}>
              <Icon name="system" size={16} /> Change the plan
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </SystemWindow>
  );
}

/** Sunday: a bottom sheet asking how to train next week. */
export function SundayPlanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="mx-auto max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-panel p-4 pb-8 ring-1 ring-white/10"
            initial={{ y: 60 }}
            animate={{ y: 0 }}
            exit={{ y: 60 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
            <h2 className="font-display text-xl font-bold text-white">How will you train next week?</h2>
            <p className="mb-3 mt-1 text-sm text-dim">Your level-ups follow your training: the stats you work on most grow most.</p>
            <WeeklyPlanCard startOpen onSaved={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
