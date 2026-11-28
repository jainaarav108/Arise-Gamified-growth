import { Icon } from '../components/icons';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { RankBadge, STAT_INFO, StatTag, SystemWindow } from '../components/ui';
import { EMPTY_STATE, awaken as previewAwaken } from '../game/engine';
import { STATS } from '../game/types';
import { sfx } from '../fx';
import { FOCUS_INFO, QUEST_LIBRARY, TIER_REWARD, suggestQuests } from '../game/quests';
import type { Focus } from '../game/types';
import { useGame } from '../store';

const FOCI: Focus[] = ['body', 'health', 'mind', 'focus', 'discipline'];
const TIMES = [
  { m: 15, label: '15 min', sub: 'Light' },
  { m: 30, label: '30 min', sub: 'Steady' },
  { m: 60, label: '1 hour', sub: 'Serious' },
  { m: 120, label: '2+ hours', sub: 'All in' },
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

/** Starting stats for the chosen paths, computed by the real engine. */
function BasePreview({ focus }: { focus: Focus[] }) {
  const base = previewAwaken(EMPTY_STATE, { name: 'x', focus, hardMode: false, questIds: [] }).player!.baseStats;
  return (
    <div className="mb-4 grid grid-cols-5 gap-1.5">
      {STATS.map((st) => (
        <div key={st} className="rounded-[6px] bg-raised py-2 text-center">
          <span className={`flex justify-center ${STAT_INFO[st].color}`}>{STAT_INFO[st].icon}</span>
          <motion.span key={base[st]} initial={{ scale: 1.4, color: '#ffb547' }} animate={{ scale: 1, color: '#ffffff' }} className="num mt-1 block text-lg font-bold">
            {base[st]}
          </motion.span>
          <span className="font-display text-[10px] font-semibold tracking-wider text-dim">{st}</span>
        </div>
      ))}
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
        <motion.h2
          initial={{ opacity: 0, letterSpacing: '0.7em' }}
          animate={{ opacity: 1, letterSpacing: '0.12em' }}
          transition={{ delay: 1.1, duration: 0.8 }}
          className="mt-2 font-display text-4xl font-bold uppercase text-white"
        >
          {name}
        </motion.h2>
      </div>
    </motion.div>
  );
}

export default function Awakening() {
  const awaken = useGame((s) => s.awaken);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(false);
  const [name, setName] = useState('');
  const [focus, setFocus] = useState<Focus[]>([]);
  const [minutes, setMinutes] = useState(30);
  const [hardMode, setHardMode] = useState(false);
  const [quests, setQuests] = useState<string[]>([]);

  const next = () => {
    sfx.tap();
    if (step === 3) setQuests(suggestQuests(focus, minutes));
    setStep(step + 1);
  };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const [done, setDone] = useState(false);
  const finish = () => {
    sfx.levelUp();
    setDone(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => awaken({ name, focus, hardMode, questIds: quests }), reduce ? 0 : 2600);
  };

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-full max-w-md flex-col justify-center px-4 py-6">
      {done && <Awakened name={name.trim() || 'Hunter'} />}
      {step > 0 && (
        <div className="mb-5">
          <div className="mb-2 flex justify-between font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-dim">
            <span>Awakening</span>
            <span className="num">{step}/4</span>
          </div>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((i) => (
              <motion.span key={i} className="h-1 flex-1 rounded-full" animate={{ backgroundColor: i <= step ? '#5ce1ff' : 'rgba(255,255,255,0.08)' }} />
            ))}
          </div>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03 }} transition={{ duration: 0.25 }}>
          {step === 0 && (
            <div className="space-y-6 text-center">
              <h1 className="font-display text-5xl font-bold tracking-[0.3em] text-white" style={{ textShadow: '0 0 40px rgba(92,225,255,.45)' }}>ARISE</h1>
              <SystemWindow title="System Notice" className="scanline overflow-hidden text-left">
                <p className="min-h-[96px] text-lg leading-snug">
                  <Typer text="A hidden System has detected potential in you. Accept, and your real life becomes a game: daily quests, ranks, rewards — and penalties." onDone={() => setTyped(true)} />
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
                Confirm
              </button>
            </SystemWindow>
          )}

          {step === 2 && (
            <SystemWindow title="Choose your path">
              <p className="mb-3 text-lg">Which areas do you want to level up? Pick one or more.</p>
              <BasePreview focus={focus} />
              <div className="space-y-2">
                {FOCI.map((f) => {
                  const on = focus.includes(f);
                  return (
                    <button key={f} className={`chip flex w-full items-center justify-between ${on ? 'border-glow bg-glow/10' : 'border-edge bg-raised'}`} onClick={() => (sfx.tap(), setFocus(toggle(focus, f)))}>
                      <span>
                        <span className="block font-display text-sm font-bold tracking-wider text-white">{FOCUS_INFO[f].label}</span>
                        <span className="text-sm text-dim">{FOCUS_INFO[f].blurb}</span>
                      </span>
                      <StatTag stat={FOCUS_INFO[f].stat} />
                    </button>
                  );
                })}
              </div>
              <button className="btn-solid mt-4 w-full" disabled={!focus.length} onClick={next}>
                Next
              </button>
            </SystemWindow>
          )}

          {step === 3 && (
            <SystemWindow title="Training capacity">
              <p className="mb-3 text-lg">How much time can you give each day?</p>
              <div className="grid grid-cols-2 gap-2">
                {TIMES.map((t) => (
                  <button key={t.m} className={`chip text-center ${minutes === t.m ? 'border-glow bg-glow/10' : 'border-edge bg-raised'}`} onClick={() => (sfx.tap(), setMinutes(t.m))}>
                    <span className="block font-display text-base font-bold text-white">{t.label}</span>
                    <span className="text-sm text-dim">{t.sub}</span>
                  </button>
                ))}
              </div>
              <p className="mb-2 mt-5 text-lg">Difficulty</p>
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
              <button className="btn-solid mt-4 w-full" onClick={next}>
                Generate quests
              </button>
            </SystemWindow>
          )}

          {step === 4 && (
            <SystemWindow title="Your Daily Quests">
              <p className="mb-3 text-lg">The System prepared these. Tap to add or remove. You can change them later.</p>
              <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
                {[...QUEST_LIBRARY].sort((a, b) => Number(quests.includes(b.id)) - Number(quests.includes(a.id))).map((t) => {
                  const on = quests.includes(t.id);
                  return (
                    <button key={t.id} className={`chip flex min-h-[44px] w-full items-center justify-between gap-2 py-1.5 ${on ? 'border-glow bg-glow/15' : 'border-edge bg-raised opacity-60'}`} onClick={() => (sfx.tap(), setQuests(toggle(quests, t.id)))}>
                      <span className="text-base text-white">
                        {on ? <Icon name="check" size={14} className="-mt-0.5 mr-1 inline text-glow" /> : null}
                        {t.title}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <StatTag stat={t.stat} />
                        <span className="num text-xs text-gold">+{TIER_REWARD[t.tier].xp}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-sm text-dim">{quests.length} quests selected. 3–6 works best.</p>
              <button className="btn-solid mt-3 w-full" disabled={!quests.length} onClick={finish}>
                Arise
              </button>
            </SystemWindow>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
