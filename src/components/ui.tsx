import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';
import type { Rank, Stat } from '../game/types';
import { Icon } from './icons';

/** Panel: matte card with one cut corner. (Kept the old name so every screen uses it.) */
export function SystemWindow({
  title,
  children,
  danger,
  className = '',
  right,
}: {
  title?: string;
  children: ReactNode;
  danger?: boolean;
  className?: string;
  right?: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`sys-window ${danger ? 'danger' : ''} p-4 ${className}`}
    >
      {title && (
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2 className={`sys-title ${danger ? '!text-danger' : ''}`}>{title}</h2>
          {right}
        </header>
      )}
      {children}
    </motion.section>
  );
}
export const Panel = SystemWindow;

/** Progress bar. `color` is a Tailwind bg class. */
export function Bar({ value, max, color = 'bg-glow', className = '' }: { value: number; max: number; color?: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/[0.06] ${className}`}>
      <motion.div
        className={`h-full rounded-full ${color}`}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 110, damping: 20 }}
      />
    </div>
  );
}

/** Number that rolls to its new value. */
export function Counter({ value, className = '' }: { value: number; className?: string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString());
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.7, ease: [0.22, 1, 0.36, 1] });
    return c.stop;
  }, [value, mv]);
  return <motion.span className={`num ${className}`}>{text}</motion.span>;
}

export const RANK_HEX: Record<Rank, string> = {
  E: '#8a94a6',
  D: '#3ddc97',
  C: '#5ce1ff',
  B: '#4d7cff',
  A: '#ffb547',
  S: '#ff3d5a',
};

/** Hex rank emblem. Optional ring shows level progress (0-1). */
export function RankBadge({ rank, size = 'md', progress }: { rank: Rank; size?: 'sm' | 'md' | 'lg' | 'xl'; progress?: number }) {
  const px = { sm: 28, md: 44, lg: 68, xl: 120 }[size];
  const c = RANK_HEX[rank];
  const ring = progress !== undefined;
  const R = 46;
  const circ = 2 * Math.PI * R;
  return (
    <div className="relative shrink-0" style={{ width: px, height: px }}>
      <svg viewBox="0 0 100 100" width={px} height={px} className="absolute inset-0">
        {ring && (
          <>
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="4" />
            <motion.circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="#ffb547"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circ}
              initial={false}
              animate={{ strokeDashoffset: circ * (1 - Math.min(1, Math.max(0, progress!))) }}
              transition={{ type: 'spring', stiffness: 80, damping: 18 }}
              transform="rotate(-90 50 50)"
            />
          </>
        )}
        <g transform={ring ? 'translate(50 50) scale(.72) translate(-50 -50)' : undefined}>
          <polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="#0b0f16" stroke={c} strokeWidth="4" />
          <polygon points="50,16 80,33 80,67 50,84 20,67 20,33" fill={c} opacity=".1" />
        </g>
      </svg>
      <span
        className={`absolute inset-0 grid place-items-center font-display font-bold ${rank === 'S' ? 'shimmer' : ''}`}
        style={{
          color: rank === 'S' ? 'transparent' : c,
          fontSize: px * (ring ? 0.3 : 0.42),
          lineHeight: 1,
          ...(rank === 'S'
            ? { backgroundImage: `linear-gradient(110deg, ${c} 35%, #fff 50%, ${c} 65%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text' }
            : {}),
        }}
      >
        {rank}
      </span>
    </div>
  );
}

export const STAT_INFO: Record<Stat, { name: string; icon: ReactNode; color: string; hex: string }> = {
  STR: { name: 'Strength', icon: <Icon name="STR" size={16} />, color: 'text-rose-300', hex: '#fda4af' },
  AGI: { name: 'Agility', icon: <Icon name="AGI" size={16} />, color: 'text-emerald-300', hex: '#6ee7b7' },
  VIT: { name: 'Vitality', icon: <Icon name="VIT" size={16} />, color: 'text-amber-300', hex: '#fcd34d' },
  INT: { name: 'Intelligence', icon: <Icon name="INT" size={16} />, color: 'text-sky-300', hex: '#7dd3fc' },
  PER: { name: 'Perception', icon: <Icon name="PER" size={16} />, color: 'text-teal-300', hex: '#5eead4' },
};

export function StatTag({ stat }: { stat: Stat }) {
  const i = STAT_INFO[stat];
  return (
    <span className={`inline-flex items-center gap-1 font-display text-[11px] font-semibold tracking-wider ${i.color}`}>
      <Icon name={stat} size={13} /> {stat}
    </span>
  );
}
