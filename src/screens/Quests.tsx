import { RemindersPrompt } from '../components/Reminders';
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '../components/icons';
import { Counter, RankBadge, STAT_INFO, SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { RANKS, isSealed, itemCount, levelInfo, nextMultiplierAt, rankForLevel, streakMultiplier } from '../game/engine';
import { TIER_REWARD } from '../game/quests';
import type { Stat } from '../game/types';
import { ONLINE } from '../lib/supabase';
import { useGuest } from '../lib/demo';
import { useGuildQuests } from '../lib/useGuildQuests';
import { useGame } from '../store';
import { SundayPlanSheet } from '../components/WeeklyPlan';
import { openTab } from '../components/EventPopup';
import { useGate } from '../lib/useGate';
import { needsWeeklyPlan } from '../game/engine';

// ---------- time ----------
function useCountdown() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const ms = midnight.getTime() - now.getTime();
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return { label: [h, m, s].map((x) => String(x).padStart(2, '0')).join(':'), hours: h, left: ms / 86_400_000 };
}

// ---------- XP burst: particles fly from a quest card into the XP ring ----------
type Burst = { id: number; from: DOMRect; to: DOMRect; xp: number; color: string };

function BurstLayer({ bursts, onDone }: { bursts: Burst[]; onDone: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-40">
      {bursts.map((b) => {
        const sx = b.from.left + b.from.width * 0.82;
        const sy = b.from.top + b.from.height / 2;
        const tx = b.to.left + b.to.width / 2;
        const ty = b.to.top + b.to.height / 2;
        return (
          <div key={b.id}>
            <motion.span
              className="num absolute font-bold text-gold"
              style={{ left: sx - 30, top: sy - 12, textShadow: '0 0 12px rgba(255,181,71,.7)' }}
              initial={{ opacity: 0, y: 0, scale: 0.8 }}
              animate={{ opacity: [0, 1, 1, 0], y: -42, scale: 1.1 }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            >
              +{b.xp} XP
            </motion.span>
            {Array.from({ length: 12 }, (_, i) => {
              const spread = (i - 5.5) * 7;
              return (
                <motion.span
                  key={i}
                  className="absolute h-1.5 w-1.5 rounded-full"
                  style={{ left: sx, top: sy, background: i % 3 ? '#ffb547' : b.color, boxShadow: '0 0 8px currentColor', color: '#ffb547' }}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{
                    x: [0, spread * 2, tx - sx],
                    y: [0, -40 - Math.abs(spread) * 1.5, ty - sy],
                    opacity: [1, 1, 0.2],
                    scale: [1, 1.3, 0.4],
                  }}
                  transition={{ duration: 0.75, delay: 0.05 + i * 0.025, ease: [0.5, 0, 0.75, 0] }}
                  onAnimationComplete={i === 11 ? () => onDone(b.id) : undefined}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ---------- hunter card ----------
function GateRing({ left, label, danger, cleared }: { left: number; label: string; danger: boolean; cleared: boolean }) {
  const R = 40;
  const circ = 2 * Math.PI * R;
  const col = cleared ? '#3ddc97' : danger ? '#ff3d5a' : '#5ce1ff';
  return (
    <div className="relative grid h-[92px] w-[92px] shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="5" />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke={col}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={cleared ? 0 : circ * (1 - left)}
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dashoffset 1s linear, stroke .4s' }}
        />
      </svg>
      <div className={`text-center ${danger && !cleared ? 'animate-pulse' : ''}`}>
        {cleared ? (
          <Icon name="check" size={26} className="mx-auto text-mana" />
        ) : (
          <span className={`num block text-[13px] font-bold ${danger ? 'text-danger' : 'text-ink'}`}>{label}</span>
        )}
        <span className="mt-0.5 block font-display text-[9px] font-semibold uppercase tracking-[0.18em] text-dim">{cleared ? 'Cleared' : 'Gate closes'}</span>
      </div>
    </div>
  );
}

function HunterCard({ ringRef, cleared }: { ringRef: RefObject<HTMLDivElement>; cleared: boolean }) {
  const player = useGame((s) => s.player)!;
  const today = useGame((s) => s.today);
  const { label, hours, left } = useCountdown();
  const lvl = levelInfo(player.totalXp);
  const rank = rankForLevel(lvl.level);
  const rankName = RANKS.find((r) => r.rank === rank)!.name;
  const potion = (today?.boost ?? 1) > 1;
  const mult = streakMultiplier(player.streak) * (today?.boost ?? 1);
  const nextAt = nextMultiplierAt(player.streak);

  return (
    <SystemWindow className="!p-0">
      {/* light behind the emblem */}
      <div className="pointer-events-none absolute -left-10 -top-16 h-52 w-52 rounded-full bg-glow/10 blur-3xl" />
      <div className="relative flex items-center gap-3 p-4 pb-3">
        <div ref={ringRef}>
          <RankBadge rank={rank} size="lg" progress={lvl.into / lvl.need} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xl font-bold leading-tight tracking-wide text-white">{player.name}</div>
          <div className="text-sm text-dim">{rankName}</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-sm font-semibold text-ink">LV</span>
            <Counter value={lvl.level} className="text-2xl font-bold text-white" />
            <span className="num text-xs text-dim">
              <Counter value={lvl.into} />/{lvl.need} XP
            </span>
          </div>
        </div>
        <GateRing left={left} label={label} danger={hours < 3} cleared={cleared} />
      </div>
      <div className="relative flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-4 py-3">
        <span className="pill bg-orange-400/10 text-orange-300 ring-1 ring-orange-300/25">
          <Icon name="flame" size={13} /> <span className="num">{player.streak}</span> day streak
        </span>
        <span className="pill bg-glow/10 text-glow ring-1 ring-glow/25">
          <Icon name="bolt" size={12} /> <span className="num">×{Number(mult.toFixed(2))}</span> {potion ? 'potion' : 'XP'}
        </span>
        <span className="pill bg-gold/10 text-gold ring-1 ring-gold/25">
          <Icon name="coin" size={12} /> <Counter value={player.gold} />
        </span>
        {nextAt && <span className="ml-auto text-xs text-dim">×{streakMultiplier(nextAt)} at {nextAt} days</span>}
      </div>
    </SystemWindow>
  );
}

// ---------- quest card: swipe right or tap the box ----------
function QuestCard({
  title,
  detail,
  stat,
  xp,
  done,
  disabled,
  accent = 'ice',
  onToggle,
}: {
  title: string;
  detail: string;
  stat: Stat;
  xp: number;
  done: boolean;
  disabled?: boolean;
  accent?: 'ice' | 'jade';
  onToggle: (el: HTMLElement) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const fill = useTransform(x, [0, 110], [0, 1]);
  const info = STAT_INFO[stat];
  const doneCls = accent === 'jade' ? 'bg-mana/[0.08] ring-mana/40' : 'bg-mana/[0.07] ring-mana/35';

  const end = (_: unknown, i: PanInfo) => {
    if (!done && i.offset.x > 100 && ref.current) onToggle(ref.current);
  };

  return (
    <div className="relative overflow-hidden rounded-[6px]">
      {/* revealed behind the card while swiping */}
      {!done && !disabled && (
        <motion.div style={{ opacity: fill }} className="absolute inset-0 flex items-center bg-mana/20 pl-4 text-mana">
          <Icon name="check" size={22} />
          <span className="ml-2 font-display text-xs font-semibold uppercase tracking-[0.2em]">Clear</span>
        </motion.div>
      )}
      <motion.div
        ref={ref}
        drag={!done && !disabled ? 'x' : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 0.6 }}
        dragSnapToOrigin
        onDragEnd={end}
        style={{ x }}
        layout
        className={`relative flex items-center gap-3 rounded-[6px] p-3 pl-0 ring-1 transition-colors ${
          done ? doneCls : 'bg-raised ring-white/[0.06] hover:ring-white/15'
        }`}
      >
        <span className="h-10 w-1 shrink-0 rounded-r-full" style={{ background: done ? '#3ddc97' : info.hex, opacity: done ? 0.8 : 0.9 }} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[17px] font-semibold leading-tight ${done ? 'text-dim line-through decoration-mana/60' : 'text-white'}`}>{title}</span>
          <span className="mt-0.5 flex items-center gap-2 text-sm text-dim">
            <span className={`inline-flex items-center gap-1 font-display text-[11px] font-semibold tracking-wider ${info.color}`}>
              {info.icon}
              {stat}
            </span>
            <span className="truncate">{detail}</span>
          </span>
        </span>
        <span className={`num shrink-0 text-xs font-bold ${done ? 'text-mana' : accent === 'jade' ? 'text-mana' : 'text-gold'}`}>+{xp}</span>
        <button
          disabled={disabled}
          aria-label={done ? `Undo ${title}` : `Complete ${title}`}
          aria-pressed={done}
          onClick={() => ref.current && onToggle(ref.current)}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-[6px] ring-1 transition-[background-color,transform] active:scale-90 ${
            done ? 'bg-mana text-void ring-mana' : 'bg-void/60 text-transparent ring-white/15 hover:ring-glow/60'
          }`}
        >
          <motion.span animate={done ? { scale: [0.4, 1.25, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
            <Icon name="check" size={20} strokeWidth={2.5} />
          </motion.span>
        </button>
      </motion.div>
    </div>
  );
}

// ---------- hold to confirm (penalty) ----------
function HoldButton({ label, onDone }: { label: string; onDone: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number>();
  const start = () => {
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      onDone();
    }, 1500);
  };
  const stop = () => {
    setHolding(false);
    window.clearTimeout(timer.current);
  };
  return (
    <button
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !holding && start()}
      onKeyUp={stop}
      onContextMenu={(e) => e.preventDefault()}
      className="relative mt-4 w-full overflow-hidden rounded-[4px] bg-danger/15 py-4 font-display text-sm font-semibold uppercase tracking-[0.16em] text-white ring-1 ring-danger/70 active:scale-[0.98]"
    >
      <motion.span
        className="absolute inset-y-0 left-0 bg-danger"
        initial={false}
        animate={{ width: holding ? '100%' : '0%' }}
        transition={{ duration: holding ? 1.5 : 0.2, ease: 'linear' }}
      />
      <span className="relative">{holding ? 'Keep holding…' : label}</span>
    </button>
  );
}

// ---------- screen ----------
export default function Quests() {
  const player = useGame((s) => s.player)!;
  const today = useGame((s) => s.today);
  const toggleQuest = useGame((s) => s.toggleQuest);
  const clearPenalty = useGame((s) => s.clearPenalty);
  const useItem = useGame((s) => s.useItem);
  const guest = useGuest((s) => s.guest);
  const ringRef = useRef<HTMLDivElement>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);

  const mult = streakMultiplier(player.streak) * (today?.boost ?? 1);
  const sealed = isSealed(today);
  const quests = today?.quests ?? [];
  const done = quests.filter((q) => q.done).length;
  const cleared = !!today?.clearedBonusGiven;
  const penaltyOpen = !!today?.penalty && !today.penalty.done;

  const burst = (el: HTMLElement, xp: number, color = '#5ce1ff') => {
    if (!ringRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = { id: Date.now() + Math.random(), from: el.getBoundingClientRect(), to: ringRef.current.getBoundingClientRect(), xp, color };
    setBursts((x) => [...x, b]);
  };

  return (
    <div className="space-y-4">
      <HunterCard ringRef={ringRef} cleared={cleared} />

      <RemindersPrompt />
      <WeekBanner />
      {(ONLINE || guest) && <GateBanner />}

      {/* penalty */}
      <AnimatePresence>
        {penaltyOpen && (
          <motion.div exit={{ opacity: 0, scale: 0.96, filter: 'blur(6px)' }} transition={{ duration: 0.35 }}>
            <SystemWindow danger>
              <div className="flex items-center gap-2 text-danger">
                <Icon name="warn" size={18} />
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.28em]">Penalty Zone</h2>
              </div>
              <p className="mt-3 font-display text-2xl font-bold leading-tight text-white">{today!.penalty!.title.replace('PENALTY: ', '')}</p>
              <p className="mt-1.5 text-base text-rose-100/75">You failed your Daily Quest. Survive this to unseal today's quests.</p>
              <HoldButton label="Hold when completed" onDone={() => clearPenalty()} />
              {itemCount(player, 'pass') > 0 && (
                <button className="btn mt-2 w-full !text-gold" onClick={() => useItem('pass')}>
                  <Icon name="pass" size={16} /> Use Penalty Pass ({itemCount(player, 'pass')})
                </button>
              )}
            </SystemWindow>
          </motion.div>
        )}
      </AnimatePresence>

      {/* daily quest */}
      <section className="relative">
        <header className="mb-2.5 flex items-end justify-between px-0.5">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-white">Daily Quest</h2>
            <p className="text-sm text-dim">{sealed ? 'Sealed until the penalty is cleared' : cleared ? 'All clear. Come back tomorrow.' : 'Swipe right or tap the box to clear'}</p>
          </div>
          <span className={`num text-sm font-bold ${cleared ? 'text-mana' : 'text-ink'}`}>
            {done}/{quests.length}
          </span>
        </header>
        {/* segmented progress */}
        {quests.length > 0 && (
          <div className="mb-3 flex gap-1">
            {quests.map((q) => (
              <motion.span key={q.templateId} className="h-1 flex-1 rounded-full" animate={{ backgroundColor: q.done ? '#3ddc97' : 'rgba(255,255,255,0.08)' }} />
            ))}
          </div>
        )}

        <div className={`relative ${sealed ? 'pointer-events-none' : ''}`}>
          {quests.length === 0 && <p className="text-dim">No quests set. Add some in System.</p>}
          <ul className={`space-y-2 transition-[filter,opacity] ${sealed ? 'opacity-35 blur-[1.5px] grayscale' : ''}`}>
            {quests.map((q) => {
              const xp = Math.round(q.xp * (q.done ? 1 : mult));
              return (
                <li key={q.templateId}>
                  <QuestCard
                    title={q.title}
                    detail={q.detail}
                    stat={q.stat}
                    xp={q.done ? (today?.awarded[q.templateId] ?? q.xp) : xp}
                    done={q.done}
                    disabled={sealed}
                    onToggle={(el) => {
                      if (!q.done) {
                        sfx.complete();
                        burst(el, xp, STAT_INFO[q.stat].hex);
                      } else sfx.undo();
                      toggleQuest(q.templateId);
                    }}
                  />
                </li>
              );
            })}
          </ul>
          {sealed && (
            <div className="absolute inset-0 grid place-items-center">
              <div className="flex items-center gap-2 rounded-full bg-[#1a0b10]/90 px-4 py-2 text-danger ring-1 ring-danger/50">
                <Icon name="lock" size={16} />
                <span className="font-display text-xs font-bold uppercase tracking-[0.2em]">Sealed</span>
              </div>
            </div>
          )}
        </div>

        {!cleared && !sealed && quests.length > 0 && (
          <p className="mt-3 flex items-start gap-2 text-sm text-rose-300/80">
            <Icon name="warn" size={15} className="mt-0.5" />
            Leave any quest unfinished by midnight and you enter the Penalty Zone{player.hardMode ? ' and lose XP' : ''}.
          </p>
        )}
      </section>

      {ONLINE && !guest && <GuildQuestList mult={mult} sealed={sealed} burst={burst} />}
      <BurstLayer bursts={bursts} onDone={(id) => setBursts((x) => x.filter((b) => b.id !== id))} />
    </div>
  );
}

function GuildQuestList({ mult, sealed, burst }: { mult: number; sealed: boolean; burst: (el: HTMLElement, xp: number, color?: string) => void }) {
  const { guildId, quests } = useGuildQuests();
  const done = useGame((s) => s.today?.guildDone ?? {});
  const toggle = useGame((s) => s.toggleGuildQuest);
  if (!guildId) return null;
  return (
    <section className={sealed ? 'pointer-events-none opacity-35 grayscale' : ''}>
      <header className="mb-2.5 flex items-end justify-between px-0.5">
        <div>
          <h2 className="font-display text-lg font-bold tracking-wide text-white">Guild Quests</h2>
          <p className="text-sm text-dim">Bonus. Counts for you and your guild.</p>
        </div>
        <span className="pill bg-mana/10 text-mana ring-1 ring-mana/30">Bonus</span>
      </header>
      {quests.length === 0 ? (
        <p className="text-base text-dim">No guild quests yet. Post one in the Guild tab.</p>
      ) : (
        <ul className="space-y-2">
          {quests.map((q) => {
            const d = done[q.id];
            const xp = d ? d.xp : Math.round(TIER_REWARD[q.tier].xp * mult);
            return (
              <li key={q.id}>
                <QuestCard
                  title={q.title}
                  detail={`by ${q.creator_name}${q.detail ? ` · ${q.detail}` : ''}`}
                  stat={q.stat}
                  xp={xp}
                  done={!!d}
                  disabled={sealed}
                  accent="jade"
                  onToggle={(el) => {
                    if (!d) {
                      sfx.complete();
                      burst(el, xp, '#3ddc97');
                    } else sfx.undo();
                    toggle({ id: q.id, title: q.title, detail: q.detail, stat: q.stat, tier: q.tier });
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Sunday: plan next week. */
function WeekBanner() {
  const due = useGame((s) => needsWeeklyPlan(s));
  const [open, setOpen] = useState(false);
  if (!due && !open) return null;
  return (
    <>
      {due && (
        <button
          onClick={() => (sfx.tap(), setOpen(true))}
          className="flex w-full items-center gap-3 rounded-[10px] bg-glow/10 p-3 text-left ring-1 ring-glow/40 transition active:scale-[0.99]"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-glow text-void">
            <Icon name="system" size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-sm font-bold text-white">Plan next week</span>
            <span className="block text-sm text-dim">Pick up to 2 stats to boost next week.</span>
          </span>
          <Icon name="arrow" size={18} className="text-glow" />
        </button>
      )}
      <SundayPlanSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** A Gate is open in your guild. */
function GateBanner() {
  const { view } = useGate();
  const g = view?.gate;
  if (!g || (g.status !== 'open' && !view?.claimable)) return null;
  const left = view!.quests.filter((q) => q.progress < q.target).length;
  const hours = Math.max(0, Math.round((new Date(g.closes_at).getTime() - Date.now()) / 3_600_000));
  return (
    <button
      onClick={() => (sfx.tab(), openTab('guild'))}
      className="flex w-full items-center gap-3 rounded-[10px] bg-gold/10 p-3 text-left ring-1 ring-gold/40 transition active:scale-[0.99]"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-gold text-void">
        <Icon name="lock" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-sm font-bold text-white">{view!.claimable ? `${g.title} cleared` : `Gate open: ${g.title}`}</span>
        <span className="block text-sm text-dim">{view!.claimable ? 'Claim your reward in Guild.' : `${left} of 3 quests to go · closes in ${hours} h`}</span>
      </span>
      <Icon name="arrow" size={18} className="text-gold" />
    </button>
  );
}
