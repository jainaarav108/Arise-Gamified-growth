import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/icons';
import { PlanEditor } from '../components/PlanEditor';
import { RankBadge, STAT_INFO, StatTag, SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { EMPTY_STATE, awaken as previewAwaken, defaultPlan, reactionLevel, scoreAssessment } from '../game/engine';
import { FOCUS_INFO } from '../game/quests';
import { STATS, type Assessment, type Focus, type Stat } from '../game/types';
import { useGame } from '../store';

const FOCI: Focus[] = ['body', 'health', 'mind', 'focus', 'discipline'];
const TIMES = [
  { m: 15, label: '15 min', sub: 'Light' },
  { m: 30, label: '30 min', sub: 'Steady' },
  { m: 60, label: '1 hour', sub: 'Serious' },
  { m: 120, label: '2+ hours', sub: 'All in' },
];

/** Self-report questions; each answer is a level from 0 to 3. */
const QUESTIONS: Record<'pushups' | 'run' | 'sleep' | 'energy' | 'reading' | 'screen', { q: string; options: string[] }> = {
  pushups: { q: 'How many push-ups can you do in a row?', options: ['0–5', '6–15', '16–30', '31+'] },
  run: { q: 'How far can you run without stopping?', options: ['Under 1 km', '1–3 km', '3–5 km', '5 km+'] },
  sleep: { q: 'How many hours do you sleep on most nights?', options: ['Under 5', '5–6', '6–7', '7–9'] },
  energy: { q: 'How is your energy on most days?', options: ['Tired all day', 'Dips often', 'Mostly fine', 'High all day'] },
  reading: { q: 'How often do you read or study on your own?', options: ['Rarely', 'Monthly', 'Weekly', 'Daily'] },
  screen: { q: 'Daily time on social and entertainment apps?', options: ['6 h+', '4–6 h', '2–4 h', 'Under 2 h'] },
};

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
    const t = setTimeout(() => setN(n + 1), 28);
    return () => clearTimeout(t);
  }, [n, text, onDone]);
  return (
    <span>
      {text.slice(0, n)}
      <span className="ml-0.5 inline-block h-[1.05em] w-[0.5em] translate-y-[3px] animate-pulse bg-glow" />
    </span>
  );
}

function Choice({ q, value, onPick }: { q: { q: string; options: string[] }; value: number | undefined; onPick: (v: number) => void }) {
  return (
    <div>
      <p className="mb-2 text-lg text-white">{q.q}</p>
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
    phase === 'go' ? 'TAP!' : phase === 'wait' ? 'Wait for it…' : phase === 'early' ? 'Too soon. Tap to try again' : times.length ? `${times[times.length - 1]} ms. Tap for the next round` : 'Tap to start';
  return (
    <div>
      <p className="mb-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-dim">Perception test · round {Math.min(3, times.length + 1)} / 3</p>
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

const STEPS = 8;

export default function Awakening() {
  const awaken = useGame((s) => s.awaken);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(false);
  const [name, setName] = useState('');
  const [ans, setAns] = useState<Partial<Assessment>>({});
  const [mindPhase, setMindPhase] = useState<'ask' | 'test'>('ask');
  const [focusPhase, setFocusPhase] = useState<'ask' | 'test'>('ask');
  const [focus, setFocus] = useState<Focus[]>([]);
  const [minutes, setMinutes] = useState(30);
  const [plan, setPlan] = useState<Record<Stat, number> | null>(null);
  const [hardMode, setHardMode] = useState(false);
  const [done, setDone] = useState(false);

  const next = () => (sfx.tap(), setStep((s) => s + 1));
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const a = (k: keyof Assessment) => ans[k];
  const full = ans as Assessment;
  const base = step >= 5 ? scoreAssessment(full) : null;

  const preview = useMemo(() => {
    if (!plan) return [];
    return previewAwaken(EMPTY_STATE, { name: name || 'Hunter', focus, hardMode, questIds: [], plan, assessment: full }).today!.quests;
  }, [plan, name, focus, hardMode, full]);

  const finish = () => {
    sfx.levelUp();
    setDone(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => awaken({ name, focus, hardMode, questIds: [], assessment: full, plan: plan ?? undefined }), reduce ? 0 : 2600);
  };

  const title = step <= 4 ? 'Assessment' : step === 5 ? 'Results' : 'Training';

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-full max-w-md flex-col justify-center px-4 py-6">
      {done && <Awakened name={name.trim() || 'Hunter'} />}
      {step > 0 && (
        <div className="mb-5">
          <div className="mb-2 flex justify-between font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-dim">
            <span>{title}</span>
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
        <motion.div
          key={`${step}-${mindPhase}-${a('math') ?? 'x'}-${focusPhase}`}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.22 }}
        >
          {step === 0 && (
            <div className="space-y-6 text-center">
              <h1 className="font-display text-5xl font-bold tracking-[0.3em] text-white" style={{ textShadow: '0 0 40px rgba(92,225,255,.45)' }}>
                ARISE
              </h1>
              <SystemWindow title="System Notice" className="scanline overflow-hidden text-left">
                <p className="min-h-[96px] text-lg leading-snug">
                  <Typer
                    text="A hidden System has detected potential in you. First it will measure you. Then your real life becomes a game: daily quests, ranks, rewards and penalties."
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
                Begin the assessment
              </button>
            </SystemWindow>
          )}

          {step === 2 && (
            <SystemWindow title="Body · STR and AGI">
              <div className="space-y-5">
                <Choice q={QUESTIONS.pushups} value={a('pushups')} onPick={(v) => setAns({ ...ans, pushups: v })} />
                <Choice q={QUESTIONS.run} value={a('run')} onPick={(v) => setAns({ ...ans, run: v })} />
              </div>
              <button className="btn-solid mt-5 w-full" disabled={a('pushups') === undefined || a('run') === undefined} onClick={next}>
                Next
              </button>
            </SystemWindow>
          )}

          {step === 3 && (
            <SystemWindow title="Health · VIT">
              <div className="space-y-5">
                <Choice q={QUESTIONS.sleep} value={a('sleep')} onPick={(v) => setAns({ ...ans, sleep: v })} />
                <Choice q={QUESTIONS.energy} value={a('energy')} onPick={(v) => setAns({ ...ans, energy: v })} />
              </div>
              <button className="btn-solid mt-5 w-full" disabled={a('sleep') === undefined || a('energy') === undefined} onClick={next}>
                Next
              </button>
            </SystemWindow>
          )}

          {step === 4 && mindPhase === 'ask' && (
            <SystemWindow title="Mind · INT">
              <Choice q={QUESTIONS.reading} value={a('reading')} onPick={(v) => setAns({ ...ans, reading: v })} />
              <p className="mt-4 text-sm text-dim">Next: three quick mental math questions.</p>
              <button className="btn-solid mt-3 w-full" disabled={a('reading') === undefined} onClick={() => (sfx.tap(), setMindPhase('test'))}>
                Start the test
              </button>
            </SystemWindow>
          )}
          {step === 4 && mindPhase === 'test' && a('math') === undefined && (
            <SystemWindow title="Mind · INT">
              <MathTest onDone={(n) => setAns({ ...ans, math: n })} />
            </SystemWindow>
          )}
          {step === 4 && a('math') !== undefined && focusPhase === 'ask' && (
            <SystemWindow title="Focus · PER">
              <Choice q={QUESTIONS.screen} value={a('screen')} onPick={(v) => setAns({ ...ans, screen: v })} />
              <p className="mt-4 text-sm text-dim">Last: a reaction test. Three rounds.</p>
              <button className="btn-solid mt-3 w-full" disabled={a('screen') === undefined} onClick={() => (sfx.tap(), setFocusPhase('test'))}>
                Start the test
              </button>
            </SystemWindow>
          )}
          {step === 4 && focusPhase === 'test' && (
            <SystemWindow title="Focus · PER">
              <ReactionTest
                onDone={(ms) => {
                  setAns((prev) => ({ ...prev, reactionMs: ms }));
                  setTimeout(() => setStep(5), 500);
                }}
              />
            </SystemWindow>
          )}

          {step === 5 && base && (
            <SystemWindow title="Your starting stats">
              <p className="mb-4 text-base text-ink/80">
                The System has measured you. Math <b className="num text-white">{full.math}/3</b> · Reaction <b className="num text-white">{full.reactionMs} ms</b>
                {reactionLevel(full.reactionMs) >= 2 ? ' (sharp)' : ''}.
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
                        animate={{ width: `${(base[s] / 20) * 100}%` }}
                        transition={{ delay: 0.15 + i * 0.12, duration: 0.7 }}
                      />
                    </div>
                    <motion.span className="num w-7 text-right text-lg font-bold text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.12 }}>
                      {base[s]}
                    </motion.span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-dim">From here, your stats grow with the training you choose each week.</p>
              <button className="btn-solid mt-4 w-full" onClick={next}>
                Choose my training
              </button>
            </SystemWindow>
          )}

          {step === 6 && (
            <SystemWindow title="What do you want to train?">
              <p className="mb-3 text-lg">Pick the areas you want to level up.</p>
              <div className="space-y-2">
                {FOCI.map((f) => {
                  const on = focus.includes(f);
                  return (
                    <button
                      key={f}
                      className={`chip flex w-full items-center justify-between ${on ? 'border-glow bg-glow/10' : 'border-edge bg-raised'}`}
                      onClick={() => (sfx.tap(), setFocus(toggle(focus, f)))}
                    >
                      <span>
                        <span className="block font-display text-sm font-bold tracking-wider text-white">{FOCUS_INFO[f].label}</span>
                        <span className="text-sm text-dim">{FOCUS_INFO[f].blurb}</span>
                      </span>
                      <StatTag stat={FOCUS_INFO[f].stat} />
                    </button>
                  );
                })}
              </div>
              <p className="mb-2 mt-5 text-lg">Time you can give each day</p>
              <div className="grid grid-cols-2 gap-2">
                {TIMES.map((t) => (
                  <button key={t.m} className={`chip text-center ${minutes === t.m ? 'border-glow bg-glow/10' : 'border-edge bg-raised'}`} onClick={() => (sfx.tap(), setMinutes(t.m))}>
                    <span className="block font-display text-base font-bold text-white">{t.label}</span>
                    <span className="text-sm text-dim">{t.sub}</span>
                  </button>
                ))}
              </div>
              <button className="btn-solid mt-4 w-full" disabled={!focus.length} onClick={() => (setPlan(defaultPlan(focus, minutes)), next())}>
                Build my plan
              </button>
            </SystemWindow>
          )}

          {step === 7 && plan && (
            <SystemWindow title="Your weekly training plan">
              <p className="mb-3 text-base text-ink/80">
                How many quests of each stat you get every day. The quests change daily; the numbers stay the same. Every Sunday you can change them for the next week.
              </p>
              <PlanEditor slots={plan} onChange={setPlan} />
              <button className="btn-solid mt-4 w-full" onClick={next}>
                Next
              </button>
            </SystemWindow>
          )}

          {step === 8 && (
            <SystemWindow title="Final step">
              <p className="mb-2 text-lg">Difficulty</p>
              <div className="grid grid-cols-2 gap-2">
                <button className={`chip ${!hardMode ? 'border-glow bg-glow/10' : 'border-edge bg-raised'}`} onClick={() => (sfx.tap(), setHardMode(false))}>
                  <span className="block font-display text-sm font-bold text-white">NORMAL</span>
                  <span className="text-sm text-dim">Fail a day: streak resets + penalty quest</span>
                </button>
                <button className={`chip ${hardMode ? 'border-danger bg-danger/10' : 'border-edge bg-raised'}`} onClick={() => (sfx.tap(), setHardMode(true))}>
                  <span className="block font-display text-sm font-bold text-danger">HARD MODE</span>
                  <span className="text-sm text-dim">Also lose XP. You can level down.</span>
                </button>
              </div>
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
              <p className="mt-3 flex items-center gap-1.5 text-sm text-dim">
                <Icon name="sync" size={14} /> Tomorrow brings different quests with the same mix.
              </p>
              <button className="btn-solid mt-4 w-full" onClick={finish}>
                Arise
              </button>
            </SystemWindow>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
