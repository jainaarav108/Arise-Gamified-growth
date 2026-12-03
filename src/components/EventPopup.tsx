import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { RANKS } from '../game/engine';
import type { Rank, SystemEvent } from '../game/types';
import { useGame } from '../store';
import { Icon } from './icons';
import { STATS } from '../game/types';
import { Counter, RANK_HEX, RankBadge, STAT_INFO } from './ui';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Ask the app shell to open a tab (used by "Spend points"). */
export const openTab = (tab: string) => window.dispatchEvent(new CustomEvent('arise:tab', { detail: tab }));

function Hint({ delay = 1.2 }: { delay?: number }) {
  return (
    <motion.p
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="mt-8 font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40"
    >
      Tap to continue
    </motion.p>
  );
}

function Label({ children, color, delay = 0.1 }: { children: ReactNode; color: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="font-display text-xs font-semibold uppercase tracking-[0.4em]"
      style={{ color }}
    >
      {children}
    </motion.div>
  );
}

/** Light rays spinning slowly behind the centrepiece. */
function Rays({ color, opacity = 0.35 }: { color: string; opacity?: number }) {
  return (
    <motion.div
      className="pointer-events-none absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2"
      initial={{ opacity: 0, rotate: 0, scale: 0.6 }}
      animate={{ opacity, rotate: 40, scale: 1 }}
      transition={{ opacity: { duration: 0.8 }, scale: { duration: 1, ease: EASE }, rotate: { duration: 14, ease: 'linear' } }}
      style={{
        background: `repeating-conic-gradient(from 0deg, ${color}00 0deg, ${color}55 4deg, ${color}00 10deg, ${color}00 22deg)`,
        maskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
        WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
      }}
    />
  );
}

function LevelUp({ e }: { e: Extract<SystemEvent, { kind: 'levelUp' }> }) {
  const from = e.level - e.points / 3;
  return (
    <>
      <Rays color="#ffb547" opacity={0.3} />
      <div className="relative text-center">
        <Label color="#ffb547">Level Up</Label>
        <motion.div
          initial={{ scale: 0.4, opacity: 0, filter: 'blur(12px)' }}
          animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
          transition={{ delay: 0.15, duration: 0.7, ease: EASE }}
          className="mt-4 flex items-baseline justify-center gap-3"
        >
          <span className="font-display text-2xl font-semibold text-white/60">LV</span>
          <LevelRoll from={from} to={e.level} />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.5 }} className="mt-6">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">Your training paid off</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {STATS.filter((st) => e.gains?.[st]).map((st, i) => (
              <motion.span
                key={st}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 1 + i * 0.12, type: 'spring', stiffness: 260, damping: 16 }}
                className={`inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 ring-1 ring-white/15 ${STAT_INFO[st].color}`}
              >
                {STAT_INFO[st].icon}
                <span className="num text-base font-bold">+{e.gains![st]}</span>
                <span className="font-display text-xs font-semibold">{st}</span>
              </motion.span>
            ))}
            {!e.gains && (
              <span className="inline-flex items-center gap-2 rounded-full bg-gold/15 px-4 py-2 text-gold ring-1 ring-gold/40">
                <Icon name="elixir" size={16} />
                <span className="font-display text-sm font-semibold uppercase tracking-[0.14em]">+{e.points} stat points</span>
              </span>
            )}
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>
          <button
            className="btn mx-auto mt-6 !px-5"
            onClick={(ev) => {
              ev.stopPropagation();
              useGame.getState().dismissEvent();
              openTab('status');
            }}
          >
            See my stats <Icon name="arrow" size={16} />
          </button>
        </motion.div>
        <Hint delay={1.4} />
      </div>
    </>
  );
}

function LevelRoll({ from, to }: { from: number; to: number }) {
  return (
    <span className="relative inline-block font-display text-[120px] font-bold leading-none text-white" style={{ textShadow: '0 0 50px rgba(255,181,71,.55)' }}>
      <motion.span className="absolute inset-0" initial={{ y: 0, opacity: 1 }} animate={{ y: -60, opacity: 0 }} transition={{ delay: 0.45, duration: 0.35 }}>
        {from}
      </motion.span>
      <motion.span className="inline-block" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.55, type: 'spring', stiffness: 260, damping: 16 }}>
        {to}
      </motion.span>
    </span>
  );
}

function RankUp({ rank }: { rank: Rank }) {
  const c = RANK_HEX[rank];
  const name = RANKS.find((r) => r.rank === rank)!.name;
  return (
    <>
      {/* black hold, then the flash */}
      <motion.div className="absolute inset-0 bg-black" initial={{ opacity: 1 }} animate={{ opacity: 0.6 }} transition={{ delay: 0.5, duration: 0.6 }} />
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(circle at 50% 45%, ${c}aa, transparent 55%)` }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0.35] }}
        transition={{ delay: 0.5, duration: 1.2, times: [0, 0.15, 1] }}
      />
      <Rays color={c} opacity={0.5} />
      <div className="relative text-center">
        <Label color={c} delay={0.3}>
          Rank Up
        </Label>
        <motion.div
          className="mt-6 flex justify-center"
          initial={{ scale: 3.5, opacity: 0, rotate: -30 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ delay: 0.55, type: 'spring', stiffness: 120, damping: 13 }}
        >
          <RankBadge rank={rank} size="xl" />
        </motion.div>
        <motion.h2
          initial={{ opacity: 0, letterSpacing: '0.8em' }}
          animate={{ opacity: 1, letterSpacing: '0.18em' }}
          transition={{ delay: 1.05, duration: 0.8, ease: EASE }}
          className="mt-6 font-display text-4xl font-bold uppercase text-white"
          style={{ textShadow: `0 0 30px ${c}` }}
        >
          {rank}-Rank
        </motion.h2>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mt-2 text-lg text-white/75">
          You are now {'EAS'.includes(rank) ? 'an' : 'a'} {name}.
        </motion.p>
        <Hint delay={2} />
      </div>
    </>
  );
}

function Penalty({ e }: { e: Extract<SystemEvent, { kind: 'penalty' }> }) {
  return (
    <>
      <motion.div
        className="absolute inset-0 bg-[#2a0610]"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0.3, 1, 0.85] }}
        transition={{ duration: 0.7, times: [0, 0.1, 0.25, 0.4, 1] }}
      />
      {/* red scan bands */}
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{ background: 'repeating-linear-gradient(0deg, rgba(255,61,90,.18) 0 2px, transparent 2px 5px)' }}
        animate={{ backgroundPositionY: ['0px', '40px'] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
      />
      <motion.div
        className="relative w-full text-center"
        animate={{ x: [0, -10, 9, -6, 4, 0] }}
        transition={{ duration: 0.45, delay: 0.1 }}
      >
        <div className="flex items-center justify-center gap-2 text-danger">
          <Icon name="warn" size={18} />
          <Label color="#ff3d5a">Warning</Label>
        </div>
        <motion.h2
          initial={{ opacity: 0, scale: 1.4 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.35 }}
          className="mt-4 font-display text-[44px] font-bold uppercase leading-none tracking-[0.06em] text-white"
          style={{ textShadow: '3px 0 0 rgba(255,61,90,.9), -3px 0 0 rgba(92,225,255,.5), 0 0 40px rgba(255,61,90,.8)' }}
        >
          Penalty
          <br />
          Zone
        </motion.h2>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="mx-auto mt-6 max-w-xs space-y-1.5 text-lg text-rose-100/85">
          <p>You failed {e.missedDays === 1 ? "yesterday's" : `${e.missedDays} days of`} Daily Quest.</p>
          {e.brokenStreak > 0 && <p className="font-semibold text-danger">Your {e.brokenStreak}-day streak is broken.</p>}
          {e.xpLost > 0 && <p className="num font-semibold text-danger">−{e.xpLost} XP</p>}
          <p className="pt-2 text-base text-rose-100/60">Today's quests are sealed until you survive a penalty quest.</p>
        </motion.div>
        <Hint delay={1.3} />
      </motion.div>
    </>
  );
}

function DailyClear({ e }: { e: Extract<SystemEvent, { kind: 'dailyClear' }> }) {
  return (
    <>
      <Rays color="#3ddc97" opacity={0.25} />
      <div className="relative text-center">
        <Label color="#3ddc97">Daily Quest</Label>
        <motion.h2
          initial={{ opacity: 0, y: 20, filter: 'blur(8px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ delay: 0.15, duration: 0.6, ease: EASE }}
          className="mt-3 font-display text-5xl font-bold uppercase tracking-[0.1em] text-white"
          style={{ textShadow: '0 0 40px rgba(61,220,151,.55)' }}
        >
          Cleared
        </motion.h2>
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.6, type: 'spring', stiffness: 200, damping: 14 }}
          className="mt-7 inline-flex items-center gap-2 text-orange-300"
        >
          <Icon name="flame" size={44} />
          <span className="num text-6xl font-bold">{e.streak}</span>
        </motion.div>
        <p className="mt-1 font-display text-xs font-semibold uppercase tracking-[0.25em] text-white/50">day streak</p>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }} className="mt-6 flex justify-center gap-3">
          <span className="pill !px-3 !py-1.5 !text-sm bg-gold/15 text-gold ring-1 ring-gold/40">
            +<Counter value={e.xp} /> XP
          </span>
          <span className="pill !px-3 !py-1.5 !text-sm bg-gold/15 text-gold ring-1 ring-gold/40">
            <Icon name="coin" size={14} /> +<Counter value={e.gold} />
          </span>
        </motion.div>
        <Hint delay={1.5} />
      </div>
    </>
  );
}

function SealBroken() {
  const shards = Array.from({ length: 14 }, (_, i) => i);
  return (
    <div className="relative text-center">
      <div className="relative mx-auto h-28 w-28">
        {shards.map((i) => {
          const a = (i / shards.length) * Math.PI * 2;
          return (
            <motion.span
              key={i}
              className="absolute left-1/2 top-1/2 h-5 w-2 bg-danger"
              style={{ clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }}
              initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
              animate={{ x: Math.cos(a) * 160, y: Math.sin(a) * 160, rotate: 360 * (i % 2 ? 1 : -1), opacity: 0 }}
              transition={{ delay: 0.35, duration: 0.9, ease: 'easeOut' }}
            />
          );
        })}
        <motion.div
          className="absolute inset-0 grid place-items-center text-danger"
          initial={{ scale: 1, opacity: 1 }}
          animate={{ scale: [1, 1.15, 0.2], opacity: [1, 1, 0] }}
          transition={{ duration: 0.5, times: [0, 0.6, 1] }}
        >
          <Icon name="lock" size={72} />
        </motion.div>
        <motion.div className="absolute inset-0 grid place-items-center text-mana" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5, type: 'spring' }}>
          <Icon name="check" size={72} strokeWidth={2.2} />
        </motion.div>
      </div>
      <Label color="#3ddc97" delay={0.7}>
        Penalty cleared
      </Label>
      <motion.h2 initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-3 font-display text-4xl font-bold uppercase tracking-[0.12em] text-white">
        Survived
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="mt-2 text-lg text-white/70">
        Today's quests are unsealed. Don't fall again.
      </motion.p>
      <Hint delay={1.3} />
    </div>
  );
}

function ItemCard({ icon, title, big, body, color }: { icon: string; title: string; big: string; body: string; color: string }) {
  return (
    <motion.div
      initial={{ scale: 0.85, opacity: 0, y: 20 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 18 }}
      className="sys-window w-full max-w-sm p-6 text-center"
    >
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl ring-1" style={{ color, background: `${color}1a`, borderColor: color, boxShadow: `inset 0 0 0 1px ${color}66` }}>
        <Icon name={icon} size={32} />
      </div>
      <div className="mt-4 font-display text-xs font-semibold uppercase tracking-[0.3em]" style={{ color }}>
        {title}
      </div>
      <div className="mt-2 font-display text-4xl font-bold text-white">{big}</div>
      <p className="mt-3 text-base leading-snug text-ink/80">{body}</p>
      <p className="mt-5 font-display text-[11px] uppercase tracking-[0.3em] text-white/40">Tap to continue</p>
    </motion.div>
  );
}

function body(e: SystemEvent): ReactNode {
  switch (e.kind) {
    case 'levelUp':
      return <LevelUp e={e} />;
    case 'rankUp':
      return <RankUp rank={e.rank} />;
    case 'penalty':
      return <Penalty e={e} />;
    case 'dailyClear':
      return <DailyClear e={e} />;
    case 'penaltyCleared':
      return <SealBroken />;
    case 'gateCleared':
      return <ItemCard icon="guild" title="Gate cleared" big={`+${e.xp} XP`} color="#3ddc97" body={`${e.title} has fallen. Your guild cleared it together: +${e.gold} Gold for your share of the work.`} />;
    case 'shieldUsed':
      return <ItemCard icon="shield" title="Streak Shield" big={`${e.streak} days`} color="#5ce1ff" body="Your shield absorbed a failed day. The streak survives and there is no penalty. Don't count on it twice." />;
    case 'itemUsed':
      if (e.item === 'potion') return <ItemCard icon="potion" title="XP Potion" big="×2 XP" color="#ffb547" body="Every quest you complete today gives double XP." />;
      if (e.item === 'elixir') return <ItemCard icon="elixir" title="Stat Elixir" big="+1 point" color="#ffb547" body="A stat point went to the stat you trained most this week." />;
      return null;
    default:
      return null;
  }
}

export default function EventPopup() {
  const event = useGame((s) => s.events[0]);
  const dismiss = useGame((s) => s.dismissEvent);
  const content = event ? body(event) : null;
  const dark = event && (event.kind === 'rankUp' || event.kind === 'penalty');

  return (
    <AnimatePresence>
      {content && (
        <motion.div
          key={JSON.stringify(event)}
          role="dialog"
          aria-modal="true"
          aria-label="System notice"
          className={`fixed inset-0 z-50 grid place-items-center overflow-hidden px-6 ${dark ? 'bg-black/85' : 'bg-void/85 backdrop-blur-md'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.25 }}
          onClick={dismiss}
        >
          {content}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
