import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FocusPicker } from '../components/FocusPicker';
import { Icon } from '../components/icons';
import { RankBadge, STAT_INFO, StatTag, SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { EMPTY_STATE, awaken as previewAwaken, bmi, reactionLevel, scoreAssessment } from '../game/engine';
import { STATS, type Assessment, type Stat } from '../game/types';
import { useGame } from '../store';

type Q = { key: keyof Assessment; q: string; options: string[] };

/** Questions per domain; each answer is a level from 0 to 3. */
const DOMAINS: { stat: Stat; title: string; questions: Q[]; test?: 'math' | 'reaction' }[] = [
  {
    stat: 'STR',
    title: 'Strength',
    questions: [
      { key: 'pushups', q: 'How many push-ups can you do in a row?', options: ['0–5', '6–15', '16–30', '31+'] },
      { key: 'pullups', q: 'How many pull-ups can you do?', options: ['0', '1–3', '4–8', '9+'] },
      { key: 'strengthDays', q: 'Strength training per week?', options: ['Never', '1 day', '2–3 days', '4+ days'] },
    ],
  },
  {
    stat: 'AGI',
    title: 'Agility',
    questions: [
      { key: 'run', q: 'How far can you run without stopping?', options: ['Under 1 km', '1–3 km', '3–5 km', '5 km+'] },
      { key: 'flexibility', q: 'Legs straight, how far down can you reach?', options: ['Above knees', 'Shins', 'Toes', 'Palms on floor'] },
      { key: 'cardioDays', q: 'Sports or cardio per week?', options: ['Never', '1 day', '2–3 days', '4+ days'] },
    ],
  },
  {
    stat: 'VIT',
    title: 'Vitality',
    questions: [
      { key: 'sleep', q: 'Hours of sleep on most nights?', options: ['Under 5', '5–6', '6–7', '7–9'] },
      { key: 'energy', q: 'Your energy on most days?', options: ['Tired all day', 'Dips often', 'Mostly fine', 'High all day'] },
      { key: 'diet', q: 'How do you usually eat?', options: ['Mostly junk', 'Mixed', 'Mostly home-cooked', 'Clean and planned'] },
      { key: 'water', q: 'Water per day?', options: ['Under 1 L', '1–2 L', '2–3 L', '3 L+'] },
    ],
  },
  {
    stat: 'INT',
    title: 'Intelligence',
    questions: [
      { key: 'reading', q: 'How often do you read or study on your own?', options: ['Rarely', 'Monthly', 'Weekly', 'Daily'] },
      { key: 'learning', q: 'Are you learning a new skill right now?', options: ['No', 'Thinking about it', 'Now and then', 'Yes, regularly'] },
    ],
    test: 'math',
  },
  {
    stat: 'PER',
    title: 'Perception',
    questions: [
      { key: 'screen', q: 'Daily time on social and entertainment apps?', options: ['6 h+', '4–6 h', '2–4 h', 'Under 2 h'] },
      { key: 'focusMins', q: 'How long can you focus before checking your phone?', options: ['Under 5 min', '5–15 min', '15–45 min', '45 min+'] },
    ],
    test: 'reaction',
  },
];

const MATH_BANK = [
  { q: '17 × 6 = ?', a: '102', options: ['96', '102', '107', '112'] },
  { q: '(48 ÷ 4) + 19 = ?', a: '31', options: ['29', '31', '33', '35'] },
  { q: 'Next in the series: 2, 6, 12, 20, …', a: '30', options: ['26', '28', '30', '32'] },
  { q: '35% of 80 = ?', a: '28', options: ['24', '26', '28', '32'] },
  { q: 'If 3 pens cost 45, 7 pens cost …', a: '105', options: ['95', '105', '115', '120'] },
  { q: '9² − 4² = ?', a: '65', options: ['55', '61', '65', '77'] },
];

function Typer({ text, onDone }: { text: string; onDone?: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) {
      onDone?.();
      return;
    }
    const t = setTimeout(() => setN(n + 1), 26);
    return () => clearTimeout(t);
  }, [n, text, onDone]);
  return (
    <span>
      {text.slice(0, n)}
      <span className="ml-0.5 inline-block h-[1.05em] w-[0.5em] translate-y-[3px] animate-pulse bg-glow" />
    </span>
  );
}

function Choice({ q, value, onPick }: { q: Q; value: number | undefined; onPick: (v: number) => void }) {
  return (
    <div>
      <p className="mb-2 text-lg leading-snug text-white">{q.q}</p>
      <div className="grid grid-cols-2 gap-2">
        {q.options.map((o, i) => (
          <button
            key={o}
            onClick={() => (sfx.tap(), onPick(i))}
            className={`chip min-h-[48px] text-center font-semibold ${value === i ? 'border-glow bg-glow/10 text-white' : 'border-edge bg-raised text-ink/85'}`}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function NumberField({ label, unit, value, onChange, min, max }: { label: string; unit: string; value: string; onChange: (v: string) => void; min: number; max: number }) {
  const n = Number(value);
  const bad = value !== '' && (!Number.isFinite(n) || n < min || n > max);
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-dim">{label}</span>
      <span className={`flex items-center rounded-[4px] border bg-void pr-3 ${bad ? 'border-danger' : 'border-edge focus-within:border-glow'}`}>
        <input
          inputMode="numeric"
          className="num min-h-[48px] w-full bg-transparent px-3 text-lg text-ink outline-none"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
          placeholder={`${min}–${max}`}
        />
        <span className="text-sm text-dim">{unit}</span>
      </span>
    </label>
  );
}

/** Three quick questions; the score is how many were right. */
function MathTest({ onDone }: { onDone: (correct: number) => void }) {
  const qs = useMemo(() => [...MATH_BANK].sort(() => Math.random() - 0.5).slice(0, 3), []);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const q = qs[i];
  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    const ok = o === q.a;
    if (ok) sfx.complete();
    else sfx.error();
    const total = right + (ok ? 1 : 0);
    setTimeout(() => {
      setPicked(null);
      if (i === qs.length - 1) onDone(total);
      else {
        setRight(total);
        setI(i + 1);
      }
    }, 650);
  };
  return (
    <div>
      <p className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-dim">
        Mind test · {i + 1} / {qs.length}
      </p>
      <p className="mb-3 font-display text-2xl font-bold text-white">{q.q}</p>
      <div className="grid grid-cols-2 gap-2">
        {q.options.map((o) => {
          const show = picked && (o === q.a ? 'border-mana bg-mana/15 text-mana' : o === picked ? 'border-danger bg-danger/15 text-danger' : 'border-edge bg-raised text-dim');
          return (
            <button key={o} onClick={() => pick(o)} className={`chip num min-h-[52px] text-center text-lg font-bold ${show || 'border-edge bg-raised text-white'}`}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Tap as soon as the panel lights up; three rounds, the average counts. */
function ReactionTest({ onDone }: { onDone: (avgMs: number) => void }) {
  const [phase, setPhase] = useState<'idle' | 'wait' | 'go' | 'early'>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const lit = useRef(0);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const arm = () => {
    setPhase('wait');
    timer.current = window.setTimeout(() => {
      lit.current = performance.now();
      setPhase('go');
    }, 1200 + Math.random() * 1800);
  };
  const tap = () => {
    if (phase === 'idle' || phase === 'early') return arm();
    if (phase === 'wait') {
      window.clearTimeout(timer.current);
      sfx.error();
      return setPhase('early');
    }
    const ms = Math.round(performance.now() - lit.current);
    sfx.tap();
    const next = [...times, ms];
    setTimes(next);
    if (next.length === 3) onDone(Math.round(next.reduce((x, y) => x + y, 0) / 3));
    else setPhase('idle');
  };
  const label =
    phase === 'go'
      ? 'TAP!'
      : phase === 'wait'
        ? 'Wait for it…'
        : phase === 'early'
          ? 'Too soon. Tap to try again'
          : times.length
            ? `${times[times.length - 1]} ms. Tap for the next round`
            : 'Tap to start';
  return (
    <div>
      <p className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-dim">Reaction test · round {Math.min(3, times.length + 1)} / 3</p>
      <p className="mb-3 text-base text-ink/80">Tap the panel the moment it lights up.</p>
      <button
        onPointerDown={tap}
        className={`grid h-48 w-full place-items-center rounded-[10px] px-4 font-display text-2xl font-bold uppercase tracking-[0.12em] transition-colors ${
          phase === 'go' ? 'bg-glow text-void' : phase === 'early' ? 'bg-danger/20 text-danger ring-1 ring-danger/50' : 'bg-raised text-ink ring-1 ring-white/10'
        }`}
      >
        {label}
      </button>
    </div>
  );
}

function Awakened({ name }: { name: string }) {
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(circle at 50% 45%, rgba(92,225,255,.45), transparent 55%)' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0.4] }}
        transition={{ delay: 0.3, duration: 1.4 }}
      />
      <div className="relative text-center">
        <motion.div initial={{ scale: 3, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 0.3, type: 'spring', stiffness: 120, damping: 13 }} className="flex justify-center">
          <RankBadge rank="E" size="xl" />
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-6 font-display text-xs font-semibold uppercase tracking-[0.4em] text-glow">
          You have awakened
        </motion.p>
        <motion.h2 initial={{ opacity: 0, letterSpacing: '0.7em' }} animate={{ opacity: 1, letterSpacing: '0.12em' }} transition={{ delay: 1.1, duration: 0.8 }} className="mt-2 font-display text-4xl font-bold uppercase text-white">
          {name}
        </motion.h2>
      </div>
    </motion.div>
  );
}

// steps: 0 notice · 1 name · 2 body · 3-7 one domain each · 8 results · 9 focus
const STEPS = 9;
const bmiLabel = (b: number) => (b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy range' : b < 30 ? 'Overweight' : 'Obese range');

export default function Awakening() {
  const awaken = useGame((s) => s.awaken);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(false);
  const [name, setName] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [age, setAge] = useState('');
  const [ans, setAns] = useState<Partial<Assessment>>({});
  const [testing, setTesting] = useState(false);
  const [focus, setFocus] = useState<Stat[]>([]);
  const [hardMode, setHardMode] = useState(false);
  const [done, setDone] = useState(false);

  const next = () => (sfx.tap(), setTesting(false), setStep((s) => s + 1));
  const h = Number(height);
  const w = Number(weight);
  const y = Number(age);
  const bodyOk = h >= 100 && h <= 250 && w >= 25 && w <= 300 && y >= 10 && y <= 100;
  const full = { ...ans, heightCm: h || undefined, weightKg: w || undefined, age: y || undefined } as Assessment;
  const stats = step >= 8 ? scoreAssessment(full) : null;
  const myBmi = bmi(h, w);

  const domain = step >= 3 && step <= 7 ? DOMAINS[step - 3] : null;
  const answered = domain ? domain.questions.every((q) => ans[q.key] !== undefined) : false;
  const testDone = domain?.test === 'math' ? ans.math !== undefined : domain?.test === 'reaction' ? ans.reactionMs !== undefined : true;

  const preview = useMemo(() => {
    if (!focus.length || step < 9) return [];
    return previewAwaken(EMPTY_STATE, { name: name || 'Hunter', focus: [], hardMode, questIds: [], focusStats: focus, assessment: full }).today!.quests;
  }, [focus, step, name, hardMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    sfx.levelUp();
    setDone(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => awaken({ name, focus: [], hardMode, questIds: [], assessment: full, focusStats: focus }), reduce ? 0 : 2600);
  };

  const label = step <= 2 ? 'Registration' : step <= 7 ? 'Assessment' : step === 8 ? 'Results' : 'Focus';

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-full max-w-md flex-col justify-center px-4 py-6">
      {done && <Awakened name={name.trim() || 'Hunter'} />}
      {step > 0 && (
        <div className="mb-5">
          <div className="mb-2 flex justify-between font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-dim">
            <span>{label}</span>
            <span className="num">
              {step}/{STEPS}
            </span>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: STEPS }, (_, i) => i + 1).map((i) => (
              <motion.span key={i} className="h-1 flex-1 rounded-full" animate={{ backgroundColor: i <= step ? '#5ce1ff' : 'rgba(255,255,255,0.08)' }} />
            ))}
          </div>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={`${step}-${testing}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
          {step === 0 && (
            <div className="space-y-6 text-center">
              <h1 className="font-display text-5xl font-bold tracking-[0.3em] text-white" style={{ textShadow: '0 0 40px rgba(92,225,255,.45)' }}>
                ARISE
              </h1>
              <SystemWindow title="System Notice" className="scanline overflow-hidden text-left">
                <p className="min-h-[96px] text-lg leading-snug">
                  <Typer
                    text="A hidden System has detected potential in you. Before you begin, it will measure your body and mind to set your starting stats."
                    onDone={() => setTyped(true)}
                  />
                </p>
              </SystemWindow>
              <button className="btn-solid w-full" disabled={!typed} onClick={next}>
                Accept
              </button>
            </div>
          )}

          {step === 1 && (
            <SystemWindow title="Player Registration">
              <p className="mb-3 text-lg">What should the System call you?</p>
              <input className="field font-display tracking-wider" maxLength={20} placeholder="Player name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              <button className="btn-solid mt-4 w-full" disabled={!name.trim()} onClick={next}>
                Next
              </button>
            </SystemWindow>
          )}

          {step === 2 && (
            <SystemWindow title="Body measurements">
              <p className="mb-4 text-base text-ink/80">Used to set your Vitality and Agility. Stays on your account only.</p>
              <div className="space-y-3">
                <NumberField label="Height" unit="cm" value={height} onChange={setHeight} min={100} max={250} />
                <NumberField label="Weight" unit="kg" value={weight} onChange={setWeight} min={25} max={300} />
                <NumberField label="Age" unit="years" value={age} onChange={setAge} min={10} max={100} />
              </div>
              {myBmi !== null && bodyOk && (
                <p className="mt-3 text-sm text-dim">
                  BMI <b className="num text-ink">{myBmi}</b> · {bmiLabel(myBmi)}
                </p>
              )}
              <button className="btn-solid mt-4 w-full" disabled={!bodyOk} onClick={next}>
                Begin the assessment
              </button>
            </SystemWindow>
          )}

          {domain && !testing && (
            <SystemWindow title={`${domain.title} · ${domain.stat}`}>
              <div className="space-y-5">
                {domain.questions.map((q) => (
                  <Choice key={q.key} q={q} value={ans[q.key] as number | undefined} onPick={(v) => setAns((a) => ({ ...a, [q.key]: v }))} />
                ))}
              </div>
              {domain.test && !testDone ? (
                <button className="btn-solid mt-5 w-full" disabled={!answered} onClick={() => (sfx.tap(), setTesting(true))}>
                  {domain.test === 'math' ? 'Next: a 3-question math test' : 'Next: a reaction test'}
                </button>
              ) : (
                <button className="btn-solid mt-5 w-full" disabled={!answered} onClick={next}>
                  Next
                </button>
              )}
            </SystemWindow>
          )}
          {domain && testing && domain.test === 'math' && (
            <SystemWindow title="Intelligence · INT">
              <MathTest
                onDone={(n) => {
                  setAns((a) => ({ ...a, math: n }));
                  setTimeout(next, 300);
                }}
              />
            </SystemWindow>
          )}
          {domain && testing && domain.test === 'reaction' && (
            <SystemWindow title="Perception · PER">
              <ReactionTest
                onDone={(ms) => {
                  setAns((a) => ({ ...a, reactionMs: ms }));
                  setTimeout(next, 500);
                }}
              />
            </SystemWindow>
          )}

          {step === 8 && stats && (
            <SystemWindow title="Your starting stats">
              <p className="mb-4 text-base text-ink/80">
                Measured from your answers and tests. Math <b className="num text-white">{full.math}/3</b> · Reaction{' '}
                <b className="num text-white">{full.reactionMs} ms</b>
                {reactionLevel(full.reactionMs) >= 2 ? ' (sharp)' : ''}
                {myBmi !== null && (
                  <>
                    {' '}
                    · BMI <b className="num text-white">{myBmi}</b>
                  </>
                )}
                .
              </p>
              <ul className="space-y-2.5">
                {STATS.map((s, i) => (
                  <li key={s} className="flex items-center gap-3">
                    <span className={`w-6 ${STAT_INFO[s].color}`}>{STAT_INFO[s].icon}</span>
                    <span className="w-24 font-display text-sm font-bold tracking-wider text-white">{STAT_INFO[s].name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: STAT_INFO[s].hex }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(stats[s] / 20) * 100}%` }}
                        transition={{ delay: 0.15 + i * 0.12, duration: 0.7 }}
                      />
                    </div>
                    <motion.span className="num w-7 text-right text-lg font-bold text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.12 }}>
                      {stats[s]}
                    </motion.span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-dim">From now on your stats grow by themselves, in the areas you train most.</p>
              <button className="btn-solid mt-4 w-full" onClick={next}>
                Choose this week's focus
              </button>
            </SystemWindow>
          )}

          {step === 9 && (
            <SystemWindow title="This week's focus">
              <p className="mb-3 text-base text-ink/80">Which stats do you want to boost this week? Pick up to 2. Every Sunday you can choose again.</p>
              <FocusPicker value={focus} onChange={setFocus} />
              {preview.length > 0 && (
                <>
                  <p className="mb-2 mt-5 text-lg">Your first Daily Quest</p>
                  <ul className="space-y-1.5">
                    {preview.map((q) => (
                      <li key={q.templateId} className="flex items-center justify-between gap-2 rounded-[6px] bg-raised px-3 py-2">
                        <span className="text-base text-white">{q.title}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          <StatTag stat={q.stat} />
                          <span className="num text-xs text-gold">+{q.xp}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <button
                onClick={() => (sfx.tap(), setHardMode(!hardMode))}
                className={`mt-4 flex w-full items-center gap-3 rounded-[8px] p-3 text-left ring-1 ${hardMode ? 'bg-danger/10 ring-danger/50' : 'bg-raised ring-white/[0.06]'}`}
              >
                <span className={`grid h-6 w-6 place-items-center rounded-full ring-1 ${hardMode ? 'bg-danger text-white ring-danger' : 'text-transparent ring-white/20'}`}>
                  <Icon name="check" size={14} strokeWidth={2.5} />
                </span>
                <span>
                  <span className={`block font-display text-sm font-bold ${hardMode ? 'text-danger' : 'text-white'}`}>Hard Mode</span>
                  <span className="block text-sm text-dim">A missed day also costs XP, and you can level down.</span>
                </span>
              </button>
              <button className="btn-solid mt-4 w-full" disabled={!focus.length} onClick={finish}>
                Arise
              </button>
            </SystemWindow>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
