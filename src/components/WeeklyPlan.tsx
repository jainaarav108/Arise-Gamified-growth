import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { addDays, cleanFocus, dateKey, weekStart } from '../game/engine';
import { STATS, type Stat, type TrainingPlan } from '../game/types';
import { sfx } from '../fx';
import { useGame } from '../store';
import { FocusPicker } from './FocusPicker';
import { Icon } from './icons';
import { STAT_INFO, SystemWindow } from './ui';

const fmt = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

/** The focus stats of a plan (older plans: the stats with the most quests). */
function focusOf(plan?: TrainingPlan): Stat[] {
  if (!plan) return [];
  if (plan.focus?.length) return plan.focus;
  const top = Math.max(...STATS.map((s) => plan.slots[s]));
  return STATS.filter((s) => plan.slots[s] === top && top > 0).slice(0, 2);
}

function Summary({ focus }: { focus: Stat[] }) {
  return (
    <span className="flex flex-wrap justify-end gap-1.5">
      {focus.map((s) => (
        <span key={s} className={`pill bg-white/[0.06] ring-1 ring-white/10 ${STAT_INFO[s].color}`}>
          {STAT_INFO[s].icon} {s}
        </span>
      ))}
    </span>
  );
}

/** This week's focus, next week's (if set), and a picker for either. */
export function WeeklyPlanCard({ startOpen = false, onSaved }: { startOpen?: boolean; onSaved?: () => void }) {
  const plan = useGame((s) => s.plan);
  const nextPlan = useGame((s) => s.nextPlan);
  const today = useGame((s) => s.today);
  const setFocus = useGame((s) => s.setFocus);
  const date = today?.date ?? dateKey();
  const nextMonday = addDays(weekStart(date), 7);
  const startedToday = !!today?.quests.some((q) => q.done);
  const [editing, setEditing] = useState(startOpen);
  const [draft, setDraft] = useState<Stat[]>(() => cleanFocus(focusOf(nextPlan ?? plan)));

  const save = (when: 'now' | 'next') => {
    sfx.allocate();
    setFocus(draft, when);
    setEditing(false);
    onSaved?.();
  };

  return (
    <SystemWindow title="Weekly focus" right={<span className="pill bg-glow/10 text-glow ring-1 ring-glow/25">Up to 2</span>}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-dim">This week</span>
          {plan ? <Summary focus={focusOf(plan)} /> : <span className="text-sm text-dim">Not set</span>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-dim">From {fmt(nextMonday)}</span>
          {nextPlan ? <Summary focus={focusOf(nextPlan)} /> : <span className="text-sm text-dim">Same as this week</span>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {editing ? (
          <motion.div key="ed" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-4">
              <FocusPicker value={draft} onChange={setDraft} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn" disabled={!draft.length} onClick={() => save('now')}>
                  {startedToday ? 'From tomorrow' : 'From today'}
                </button>
                <button className="btn-solid" disabled={!draft.length} onClick={() => save('next')}>
                  Next week
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div key="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <button className="btn mt-4 w-full" onClick={() => (sfx.tap(), setEditing(true))}>
              <Icon name="system" size={16} /> Change focus
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </SystemWindow>
  );
}

/** Sunday: a bottom sheet asking what to focus on next week. */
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
            <h2 className="font-display text-xl font-bold text-white">What will you boost next week?</h2>
            <p className="mb-3 mt-1 text-sm text-dim">Your level-ups follow your training: the stats you work on most grow most.</p>
            <WeeklyPlanCard startOpen onSaved={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
