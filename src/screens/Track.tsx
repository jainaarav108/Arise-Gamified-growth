import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { Icon } from '../components/icons';
import { LineChart } from '../components/LineChart';
import { SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { addDays, dateKey } from '../game/engine';
import { bestRecord, gymExercises, gymSeries, recordDefs } from '../game/track';
import type { GymEntry, RecordDef } from '../game/types';
import { useGame } from '../store';

type View = { page: 'home' } | { page: 'gym' } | { page: 'exercise'; id: string };

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));
const GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Other'];

function NumInput({ label, value, onChange, unit, step = 1 }: { label: string; value: string; onChange: (v: string) => void; unit?: string; step?: number }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-wider text-dim">{label}</span>
      <span className="flex items-center rounded-[4px] border border-edge bg-void pr-2 focus-within:border-glow">
        <input
          inputMode="decimal"
          step={step}
          className="num min-h-[46px] w-full min-w-0 bg-transparent px-2.5 text-lg text-ink outline-none"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))}
        />
        {unit && <span className="text-xs text-dim">{unit}</span>}
      </span>
    </label>
  );
}

function BackBar({ title, sub, onBack }: { title: string; sub?: string; onBack: () => void }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <button onClick={() => (sfx.tab(), onBack())} className="btn !min-h-[40px] !px-3" aria-label="Back">
        <Icon name="arrow" size={16} className="rotate-180" />
      </button>
      <div className="min-w-0">
        <h2 className="truncate font-display text-xl font-bold text-white">{title}</h2>
        {sub && <p className="text-sm text-dim">{sub}</p>}
      </div>
    </div>
  );
}

// ---------- home: GYM + personal records ----------
function GymCard({ onOpen }: { onOpen: () => void }) {
  const gym = useGame((s) => s.gym);
  const today = useGame((s) => s.today?.date) ?? dateKey();
  const logs = Object.entries(gym?.logs ?? {}).filter(([, h]) => h.length);
  const weekAgo = addDays(today, -6);
  const thisWeek = logs.reduce((n, [, h]) => n + h.filter((e) => e.date >= weekAgo).length, 0);
  const last = logs.map(([, h]) => h[h.length - 1].date).sort().pop();
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => (sfx.tab(), onOpen())}
      className="relative w-full overflow-hidden rounded-[14px] p-5 text-left ring-1 ring-gold/40 transition active:scale-[0.99]"
      style={{ background: 'linear-gradient(140deg, rgba(255,181,71,.2), #0e131b 50%, #0b0f16)' }}
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-gold/15 blur-2xl" />
      <div className="relative flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[10px] bg-gold text-void">
          <Icon name="STR" size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Personal tracker</p>
          <h2 className="font-display text-3xl font-bold tracking-[0.08em] text-white">GYM</h2>
        </div>
        <Icon name="arrow" size={22} className="text-gold" />
      </div>
      <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          { v: logs.length, k: 'Exercises' },
          { v: thisWeek, k: 'Logs this week' },
          { v: last ? new Date(`${last}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '—', k: 'Last session' },
        ].map((x) => (
          <div key={x.k} className="rounded-[8px] bg-void/50 py-2 ring-1 ring-white/[0.06]">
            <div className="num text-lg font-bold text-white">{x.v}</div>
            <div className="text-[11px] text-dim">{x.k}</div>
          </div>
        ))}
      </div>
    </motion.button>
  );
}

function RecordRow({ def }: { def: RecordDef }) {
  const state = useGame();
  const logRecord = useGame((s) => s.logRecord);
  const removeRecordEntry = useGame((s) => s.removeRecordEntry);
  const history = state.records?.[def.id] ?? [];
  const best = bestRecord(state, def.id);
  const prev = history.length > 1 ? history.slice(0, -1).reduce((m, e) => Math.max(m, e.value), 0) : null;
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState('');
  const n = Number(val);
  const save = () => {
    if (!(n > 0)) return;
    if (!best || n > best.value) sfx.levelUp();
    else sfx.complete();
    logRecord(def.id, n);
    setVal('');
  };
  return (
    <li className="rounded-[8px] bg-raised ring-1 ring-white/[0.06]">
      <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => (sfx.tap(), setOpen(!open))} aria-expanded={open}>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">
            {def.name} {def.custom && <span className="text-xs text-mana">· yours</span>}
          </span>
          <span className="block text-xs text-dim">{best ? `Best on ${fmtDate(best.date)}` : 'No max logged yet'}</span>
        </span>
        <span className="text-right">
          <span className="num block text-xl font-bold text-white">{best ? fmtNum(best.value) : '—'}</span>
          <span className="block text-[11px] text-dim">
            {def.unit}
            {best && prev !== null && best.value > prev && <span className="ml-1 text-mana">+{fmtNum(best.value - prev)}</span>}
          </span>
        </span>
        <Icon name="arrow" size={16} className={`text-dim transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-white/[0.06] p-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <NumInput label={`New max (${def.unit})`} value={val} onChange={setVal} />
                </div>
                <button className="btn-solid !min-h-[46px]" disabled={!(n > 0)} onClick={save}>
                  Save
                </button>
              </div>
              {best && n > best.value && <p className="mt-2 text-sm text-gold">That beats your best by {fmtNum(n - best.value)}.</p>}
              {history.length > 1 && (
                <div className="mt-3">
                  <LineChart label={def.name} unit={def.unit} points={history.map((e) => ({ date: e.date, value: e.value }))} color="#3ddc97" />
                </div>
              )}
              {history.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {history
                    .map((e, i) => ({ e, i }))
                    .reverse()
                    .slice(0, 8)
                    .map(({ e, i }) => (
                      <li key={i} className="flex items-center justify-between gap-2 text-dim">
                        <span>{fmtDate(e.date)}</span>
                        <span className="num ml-auto text-ink">
                          {fmtNum(e.value)} {def.unit}
                        </span>
                        <button className="grid h-8 w-8 place-items-center text-dim hover:text-danger" aria-label={`Delete ${fmtNum(e.value)} from ${e.date}`} onClick={() => removeRecordEntry(def.id, i)}>
                          ✕
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function Records() {
  const state = useGame();
  const addCustomRecord = useGame((s) => s.addCustomRecord);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('reps');
  return (
    <SystemWindow title="Personal records" right={<span className="text-xs text-dim">Your max so far</span>}>
      <ul className="space-y-2">
        {recordDefs(state).map((d) => (
          <RecordRow key={d.id} def={d} />
        ))}
      </ul>
      {!adding ? (
        <button className="btn mt-3 w-full" onClick={() => setAdding(true)}>
          + Track another record
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded-[8px] bg-void/50 p-3 ring-1 ring-white/[0.06]">
          <input className="field" placeholder="Record name (e.g. Burpees in 1 min)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {['reps', 'sec', 'min', 'km', 'kg'].map((u) => (
              <button key={u} onClick={() => setUnit(u)} className={`chip px-3 py-1.5 text-sm ${unit === u ? 'border-glow bg-glow/10 text-white' : 'border-edge text-dim'}`}>
                {u}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button
              className="btn-solid flex-1"
              disabled={!name.trim()}
              onClick={() => {
                addCustomRecord(name.trim(), unit);
                setName('');
                setAdding(false);
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </SystemWindow>
  );
}

// ---------- gym list ----------
const summary = (e?: GymEntry) => (e ? `${e.weight ? `${fmtNum(e.weight)} kg` : 'Bodyweight'} · ${e.reps} reps · ${e.sets} sets` : 'Not logged yet');

function GymList({ onOpen, onBack }: { onOpen: (id: string) => void; onBack: () => void }) {
  const state = useGame();
  const addGymExercise = useGame((s) => s.addGymExercise);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('Other');
  const list = gymExercises(state).filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  const logs = state.gym?.logs ?? {};
  const groups = GROUPS.filter((g) => list.some((x) => x.group === g)).concat([...new Set(list.map((x) => x.group))].filter((g) => !GROUPS.includes(g)));
  return (
    <div>
      <BackBar title="GYM" sub="Weight, reps and sets for every exercise" onBack={onBack} />
      <input className="field mb-3" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-4">
        {groups.map((g) => (
          <section key={g}>
            <h3 className="mb-1.5 px-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.24em] text-dim">{g}</h3>
            <ul className="space-y-1.5">
              {list
                .filter((x) => x.group === g)
                .map((x) => {
                  const h = logs[x.id] ?? [];
                  const last = h[h.length - 1];
                  return (
                    <li key={x.id}>
                      <button
                        onClick={() => (sfx.tap(), onOpen(x.id))}
                        className="flex min-h-[56px] w-full items-center gap-3 rounded-[8px] bg-raised p-3 text-left ring-1 ring-white/[0.06] transition hover:ring-white/15 active:scale-[0.99]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-white">
                            {x.name} {x.custom && <span className="text-xs text-mana">· yours</span>}
                          </span>
                          <span className={`block text-sm ${last ? 'text-ink/80' : 'text-dim'}`}>{summary(last)}</span>
                        </span>
                        {h.length > 0 && <span className="num text-xs text-dim">{h.length}×</span>}
                        <Icon name="arrow" size={16} className="text-dim" />
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
        {!list.length && <p className="text-dim">No exercise matches “{q}”. Add it below.</p>}
      </div>
      {!adding ? (
        <button className="btn mt-4 w-full" onClick={() => (setAdding(true), setName(q.trim()))}>
          + Add your own exercise
        </button>
      ) : (
        <div className="mt-4 space-y-2 rounded-[8px] bg-void/50 p-3 ring-1 ring-white/[0.06]">
          <input className="field" placeholder="Exercise name (e.g. Cable Crossover)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {GROUPS.map((g) => (
              <button key={g} onClick={() => setGroup(g)} className={`chip px-3 py-1.5 text-sm ${group === g ? 'border-glow bg-glow/10 text-white' : 'border-edge text-dim'}`}>
                {g}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button
              className="btn-solid flex-1"
              disabled={!name.trim()}
              onClick={() => {
                const id = addGymExercise(name.trim(), group);
                setAdding(false);
                setName('');
                setQ('');
                onOpen(id);
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- one exercise ----------
function Exercise({ id, onBack }: { id: string; onBack: () => void }) {
  const state = useGame();
  const logGym = useGame((s) => s.logGym);
  const removeGymEntry = useGame((s) => s.removeGymEntry);
  const ex = gymExercises(state).find((x) => x.id === id);
  const h = state.gym?.logs[id] ?? [];
  const last = h[h.length - 1];
  const [w, setW] = useState(last ? String(last.weight) : '');
  const [r, setR] = useState(last ? String(last.reps) : '');
  const [s, setS] = useState(last ? String(last.sets) : '3');
  const series = useMemo(() => gymSeries(h), [h]);
  const best = series.reduce((m, p) => Math.max(m, p.value), 0);
  if (!ex) return null;
  const valid = Number(w) >= 0 && w !== '' && Number(r) >= 1 && Number(s) >= 1;
  const log = () => {
    if (!valid) return;
    if (Number(w) > best && h.length) sfx.levelUp();
    else sfx.complete();
    logGym(id, { weight: Number(w), reps: Number(r), sets: Number(s) });
  };
  return (
    <div className="space-y-4">
      <BackBar title={ex.name} sub={ex.group} onBack={onBack} />

      <SystemWindow title="Current">
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { v: last ? (last.weight ? fmtNum(last.weight) : 'BW') : '—', k: last?.weight ? 'kg' : 'weight' },
            { v: last ? last.reps : '—', k: 'reps' },
            { v: last ? last.sets : '—', k: 'sets' },
          ].map((x) => (
            <div key={x.k} className="rounded-[8px] bg-raised py-3">
              <div className="num text-2xl font-bold text-white">{x.v}</div>
              <div className="text-xs text-dim">{x.k}</div>
            </div>
          ))}
        </div>
        {best > 0 && (
          <p className="mt-2 text-sm text-dim">
            Heaviest: <b className="num text-gold">{fmtNum(best)} kg</b>
          </p>
        )}
      </SystemWindow>

      <SystemWindow title="Log a session">
        <div className="grid grid-cols-3 gap-2">
          <NumInput label="Weight" unit="kg" value={w} onChange={setW} step={2.5} />
          <NumInput label="Reps" value={r} onChange={setR} />
          <NumInput label="Sets" value={s} onChange={setS} />
        </div>
        <p className="mt-1.5 text-xs text-dim">Use 0 kg for bodyweight exercises.</p>
        <button className="btn-solid mt-3 w-full" disabled={!valid} onClick={log}>
          Log today
        </button>
        {valid && best > 0 && Number(w) > best && <p className="mt-2 text-sm text-gold">New heaviest: +{fmtNum(Number(w) - best)} kg on your best.</p>}
      </SystemWindow>

      <SystemWindow title="Progress" right={<span className="text-xs text-dim">Heaviest weight per day</span>}>
        <LineChart label={`${ex.name} weight`} unit="kg" points={series} color="#ffb547" />
      </SystemWindow>

      {h.length > 0 && (
        <SystemWindow title="History">
          <ul className="space-y-1">
            {h
              .map((e, i) => ({ e, i }))
              .reverse()
              .map(({ e, i }) => (
                <li key={i} className="flex items-center gap-2 border-b border-white/[0.05] py-1.5 text-sm last:border-0">
                  <span className="w-28 text-dim">{fmtDate(e.date)}</span>
                  <span className="num flex-1 text-ink">
                    {e.weight ? `${fmtNum(e.weight)} kg` : 'BW'} × {e.reps} × {e.sets}
                  </span>
                  <button className="grid h-8 w-8 place-items-center text-dim hover:text-danger" aria-label={`Delete the ${e.date} session`} onClick={() => removeGymEntry(id, i)}>
                    ✕
                  </button>
                </li>
              ))}
          </ul>
        </SystemWindow>
      )}
    </div>
  );
}

export default function Track() {
  const [view, setView] = useState<View>({ page: 'home' });
  const top = () => document.querySelector('main')?.scrollTo({ top: 0 });
  const go = (v: View) => (setView(v), top());
  return (
    <AnimatePresence mode="wait">
      <motion.div key={view.page + ('id' in view ? view.id : '')} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
        {view.page === 'home' && (
          <div className="space-y-4">
            <GymCard onOpen={() => go({ page: 'gym' })} />
            <Records />
          </div>
        )}
        {view.page === 'gym' && <GymList onOpen={(id) => go({ page: 'exercise', id })} onBack={() => go({ page: 'home' })} />}
        {view.page === 'exercise' && <Exercise id={view.id} onBack={() => go({ page: 'gym' })} />}
      </motion.div>
    </AnimatePresence>
  );
}
