import { DAILY_QUESTS, FOCUS_SLOTS, MAX_FOCUS } from '../game/engine';
import { STATS, type Stat } from '../game/types';
import { sfx } from '../fx';
import { Icon } from './icons';
import { STAT_INFO } from './ui';

const WHAT: Record<Stat, string> = {
  STR: 'Push-ups, squats, workouts',
  AGI: 'Running, walking, mobility',
  VIT: 'Sleep, water, food',
  INT: 'Reading, study, skills',
  PER: 'Focus, mornings, screen time',
};

/** Pick up to 2 stats to focus on this week. */
export function FocusPicker({ value, onChange }: { value: Stat[]; onChange: (v: Stat[]) => void }) {
  const toggle = (s: Stat) => {
    if (value.includes(s)) return (sfx.undo(), onChange(value.filter((x) => x !== s)));
    if (value.length >= MAX_FOCUS) return sfx.error();
    sfx.tap();
    onChange([...value, s]);
  };
  const others = DAILY_QUESTS - value.length * FOCUS_SLOTS;
  return (
    <div>
      <ul className="space-y-2">
        {STATS.map((s) => {
          const on = value.includes(s);
          const full = !on && value.length >= MAX_FOCUS;
          const info = STAT_INFO[s];
          return (
            <li key={s}>
              <button
                onClick={() => toggle(s)}
                aria-pressed={on}
                className={`flex min-h-[56px] w-full items-center gap-3 rounded-[8px] p-3 text-left ring-1 transition active:scale-[0.99] ${
                  on ? 'bg-glow/10 ring-glow/60' : full ? 'bg-raised opacity-45 ring-white/[0.05]' : 'bg-raised ring-white/[0.06]'
                }`}
              >
                <span className={info.color}>{info.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-sm font-bold tracking-wider text-white">
                    {info.name} <span className="text-dim">· {s}</span>
                  </span>
                  <span className="block text-sm text-dim">{WHAT[s]}</span>
                </span>
                <span className={`grid h-7 w-7 place-items-center rounded-full ring-1 ${on ? 'bg-glow text-void ring-glow' : 'text-transparent ring-white/20'}`}>
                  <Icon name="check" size={16} strokeWidth={2.5} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 rounded-[8px] bg-void/60 p-3 text-sm text-ink/80 ring-1 ring-white/[0.06]">
        {value.length ? (
          <>
            Every day: <b className="text-white">{value.map((s) => `${FOCUS_SLOTS}× ${s}`).join(' + ')}</b>, plus{' '}
            <b className="text-white">{others}</b> quest{others === 1 ? '' : 's'} from the other stats, changing daily.
          </>
        ) : (
          `Pick 1 or 2 stats (up to ${MAX_FOCUS}). You still get quests from every stat.`
        )}
      </p>
    </div>
  );
}
