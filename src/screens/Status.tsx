import { motion } from 'framer-motion';
import { useRef, useState } from 'react';
import { Icon } from '../components/icons';
import { Bar, Counter, RANK_HEX, RankBadge, STAT_INFO, SystemWindow } from '../components/ui';
import { sfx } from '../fx';
import { RANKS, addDays, dateKey, levelInfo, nextRank, rankForLevel, statValue, weekStart } from '../game/engine';
import { STATS, type Player } from '../game/types';
import { shareCard } from '../lib/shareCard';
import { useGame } from '../store';

// ---------- Hunter License ----------
function License({ player }: { player: Player }) {
  const ref = useRef<HTMLDivElement>(null);
  const [glare, setGlare] = useState({ x: 30, y: 20 });
  const [busy, setBusy] = useState(false);
  const lvl = levelInfo(player.totalXp);
  const rank = rankForLevel(lvl.level);
  const col = RANK_HEX[rank];
  const rankName = RANKS.find((r) => r.rank === rank)!.name;
  const nr = nextRank(lvl.level);
  const id = `HL-${String(player.createdAt).slice(-8, -4)}-${String(player.createdAt).slice(-4)}`;
  // barcode bars from the id
  const bars = Array.from(String(player.createdAt) + String(player.totalXp), (d, i) => ({ w: (Number(d) % 3) + 1, gap: (i % 2) + 1 }));

  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    setGlare({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
      <div
        ref={ref}
        onPointerMove={move}
        className="relative overflow-hidden rounded-[14px] p-5"
        style={{
          background: `linear-gradient(145deg, ${col}26 0%, #0e131b 38%, #0b0f16 70%, ${col}14 100%)`,
          boxShadow: `inset 0 0 0 1px ${col}55, 0 20px 50px -20px ${col}66`,
        }}
      >
        {/* holo sheen follows the pointer */}
        <div
          className="pointer-events-none absolute inset-0 opacity-60 mix-blend-screen transition-[background] duration-150"
          style={{
            background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,.16), transparent 40%), linear-gradient(${100 + glare.x / 2}deg, transparent 30%, rgba(92,225,255,.08) 45%, rgba(255,181,71,.07) 55%, transparent 70%)`,
          }}
        />
        {/* fine guilloche lines */}
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ background: 'repeating-radial-gradient(circle at 85% 20%, #fff 0 1px, transparent 1px 9px)' }} />

        <div className="relative flex items-start justify-between">
          <div>
            <p className="font-display text-[10px] font-semibold uppercase tracking-[0.32em] text-dim">Hunter License</p>
            <p className="num mt-0.5 text-[11px] text-dim/80">{id}</p>
          </div>
          <span className="pill ring-1" style={{ color: col, background: `${col}1a`, boxShadow: `inset 0 0 0 1px ${col}55` }}>
            {rank}-Rank
          </span>
        </div>

        <div className="relative mt-4 flex items-center gap-4">
          <RankBadge rank={rank} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-[26px] font-bold leading-tight text-white">{player.name}</div>
            <div className="text-[15px]" style={{ color: col }}>
              {rankName}
            </div>
            <div className="mt-1 text-sm text-dim">{player.hardMode ? 'The One Who Walks the Hard Road' : 'Awakened One'}</div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display text-xs font-semibold text-dim">LV</span>
              <Counter value={lvl.level} className="text-4xl font-bold text-white" />
            </div>
          </div>
        </div>

        <div className="relative mt-4">
          <Bar value={lvl.into} max={lvl.need} color="bg-gold" className="!h-2" />
          <div className="num mt-1.5 flex justify-between text-xs text-dim">
            <span>
              {lvl.into}/{lvl.need} XP
            </span>
            {nr && (
              <span>
                {nr.rank}-Rank at LV {nr.minLevel}
              </span>
            )}
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-4 gap-2 text-center">
          {[
            { v: player.gold, k: 'Gold', c: 'text-gold' },
            { v: player.streak, k: 'Streak', c: 'text-orange-300' },
            { v: player.bestStreak, k: 'Best', c: 'text-white' },
            { v: player.daysCleared, k: 'Cleared', c: 'text-mana' },
          ].map((s) => (
            <div key={s.k} className="rounded-[6px] bg-white/[0.04] py-2">
              <Counter value={s.v} className={`block text-lg font-bold ${s.c}`} />
              <div className="font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{s.k}</div>
            </div>
          ))}
        </div>

        <div className="relative mt-4 flex items-end justify-between gap-3">
          <div className="flex h-8 items-end gap-px opacity-50" aria-hidden="true">
            {bars.slice(0, 28).map((b, i) => (
              <span key={i} className="h-full bg-white" style={{ width: b.w, marginRight: b.gap }} />
            ))}
          </div>
          <button
            className="btn !min-h-[40px] !px-3 !text-xs"
            disabled={busy}
            onClick={async () => {
              sfx.tap();
              setBusy(true);
              try {
                await shareCard(player);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="arrow" size={14} className="-rotate-45" /> {busy ? 'Making…' : 'Share'}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ---------- stat radar ----------
function Radar({ player }: { player: Player }) {
  const vals = STATS.map((s) => statValue(player, s));
  const max = Math.max(30, ...vals) + 5;
  const pt = (i: number, r: number) => {
    const a = (Math.PI * 2 * i) / STATS.length - Math.PI / 2;
    return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r];
  };
  const poly = (r: (i: number) => number) => STATS.map((_, i) => pt(i, r(i)).join(',')).join(' ');
  return (
    <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[240px]" role="img" aria-label={`Stats: ${STATS.map((s, i) => `${s} ${vals[i]}`).join(', ')}`}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={poly(() => 78 * f)} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="1" />
      ))}
      {STATS.map((_, i) => {
        const [x, y] = pt(i, 78);
        return <line key={i} x1="100" y1="100" x2={x} y2={y} stroke="rgba(255,255,255,.06)" />;
      })}
      <motion.polygon
        initial={false}
        animate={{ points: poly((i) => (vals[i] / max) * 78) }}
        transition={{ type: 'spring', stiffness: 90, damping: 15 }}
        fill="rgba(92,225,255,.18)"
        stroke="#5ce1ff"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {STATS.map((s, i) => {
        const [x, y] = pt(i, (vals[i] / max) * 78);
        const [lx, ly] = pt(i, 94);
        return (
          <g key={s}>
            <motion.circle initial={false} animate={{ cx: x, cy: y }} transition={{ type: 'spring', stiffness: 90, damping: 15 }} r="3" fill={STAT_INFO[s].hex} />
            <text x={lx} y={ly + 3} textAnchor="middle" fontSize="10" fontWeight="700" fill={STAT_INFO[s].hex} fontFamily="Chakra Petch">
              {s}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------- record ----------
function Heatmap() {
  const history = useGame((s) => s.history);
  const today = useGame((s) => s.today);
  const [pick, setPick] = useState<string | null>(null);
  const weeks = 12;
  const end = dateKey();
  const dow = (new Date().getDay() + 6) % 7;
  const start = addDays(end, -(weeks - 1) * 7 - dow);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const r = pick ? history[pick] : null;
  return (
    <>
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]">
        {days.map((d) => {
          const h = history[d];
          const isToday = d === end;
          let cls = 'bg-white/[0.05]';
          if (d > end) cls = 'bg-transparent';
          else if (isToday && today) cls = today.clearedBonusGiven ? 'bg-mana' : 'bg-white/10 ring-1 ring-glow';
          else if (h?.cleared) cls = 'bg-mana/80';
          else if (h && h.done > 0) cls = 'bg-mana/30';
          else if (h) cls = 'bg-danger/50';
          return (
            <button
              key={d}
              disabled={d > end}
              aria-label={d}
              onClick={() => setPick(pick === d ? null : d)}
              className={`aspect-square rounded-[3px] ${cls} ${pick === d ? 'ring-2 ring-white' : ''}`}
            />
          );
        })}
      </div>
      <p className="num mt-2 h-5 text-sm text-dim">
        {pick ? `${pick} · ${r ? (r.cleared ? 'Cleared' : `${r.done}/${r.total} done${r.penalty ? ' · penalty' : ''}`) : 'No record'}` : 'Tap a day to see it'}
      </p>
    </>
  );
}

export default function Status() {
  const player = useGame((s) => s.player)!;
  const log = useGame((s) => s.log);
  const plan = useGame((s) => s.plan);
  const today = useGame((s) => s.today);
  const thisWeek = weekStart(today?.date ?? dateKey());
  const week = player.week?.start === thisWeek ? player.week.statXp : null;
  const weekTotal = week ? STATS.reduce((n, s) => n + week[s], 0) : 0;

  return (
    <div className="space-y-4">
      <License player={player} />

      <SystemWindow title="Stats" right={<span className="pill bg-glow/10 text-glow ring-1 ring-glow/25">Auto growth</span>}>
        <Radar player={player} />
        <ul className="mt-2 space-y-2">
          {STATS.map((s) => {
            const info = STAT_INFO[s];
            const share = weekTotal > 0 && week ? Math.round((week[s] / weekTotal) * 100) : 0;
            return (
              <li key={s} className="rounded-[6px] bg-raised p-2 pl-3">
                <div className="flex items-center gap-3">
                  <span className={info.color}>{info.icon}</span>
                  <span className="w-24">
                    <span className="block font-display text-sm font-bold tracking-wider text-white">{s}</span>
                    <span className="block text-xs text-dim">{info.name}</span>
                  </span>
                  <div className="flex-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${share}%`, background: info.hex }} />
                    </div>
                    <div className="mt-1 flex justify-between gap-2 whitespace-nowrap text-[11px] text-dim">
                      <span>{plan?.focus?.includes(s) ? <b className="text-glow">Focus</b> : ''}</span>
                      <span>
                        <span className="num">{share}%</span> this week
                      </span>
                    </div>
                  </div>
                  <Counter value={statValue(player, s)} className="w-9 text-right text-xl font-bold text-white" />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-dim">
          Stats rise on their own when you level up: the System raises the stats you trained most this week. Change your weekly focus in System.
        </p>
      </SystemWindow>

      <SystemWindow title="Record">
        <Heatmap />
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-dim">
          <span className="inline-flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-sm bg-mana/80" /> Cleared
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-sm bg-mana/30" /> Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-sm bg-danger/50" /> Failed
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            { v: player.questsCompleted, k: 'Quests', c: 'text-white' },
            { v: player.daysCleared, k: 'Days cleared', c: 'text-mana' },
            { v: player.penaltiesTaken, k: 'Penalties', c: 'text-danger' },
          ].map((s) => (
            <div key={s.k} className="rounded-[6px] bg-raised py-2.5">
              <Counter value={s.v} className={`block text-xl font-bold ${s.c}`} />
              <div className="text-xs text-dim">{s.k}</div>
            </div>
          ))}
        </div>
      </SystemWindow>

      <SystemWindow title="System Log">
        {log.length === 0 && <p className="text-dim">Nothing yet. Complete a quest.</p>}
        <ul className="num space-y-1.5 text-[13px]">
          {log.slice(0, 12).map((e, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="shrink-0 text-dim/70">{new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="min-w-0 flex-1 truncate font-body text-ink/85">{e.reason}</span>
              <span className={`shrink-0 font-bold ${e.xp < 0 ? 'text-danger' : 'text-gold'}`}>
                {e.xp > 0 ? '+' : ''}
                {e.xp} XP
              </span>
            </li>
          ))}
        </ul>
      </SystemWindow>
    </div>
  );
}
