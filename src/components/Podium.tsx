import { motion } from 'framer-motion';
import type { Rank } from '../game/types';
import { RANK_HEX, RankBadge } from './ui';

export interface PodiumEntry {
  id: string;
  name: string;
  rank: Rank;
  score: number;
  unit: string;
  me?: boolean;
}

const PLACE = [
  { h: 96, label: '1', col: '#ffb547' },
  { h: 70, label: '2', col: '#c9d2df' },
  { h: 54, label: '3', col: '#d08a4e' },
];

/** Top three on steps: 2nd, 1st, 3rd. */
export function Podium({ top }: { top: PodiumEntry[] }) {
  const order = [top[1], top[0], top[2]].map((e, i) => ({ e, place: [1, 0, 2][i] })).filter((x) => x.e);
  return (
    <div className="grid grid-cols-3 items-end gap-2 pt-2">
      {order.map(({ e, place }, i) => {
        const p = PLACE[place];
        return (
          <motion.div
            key={e!.id}
            className="flex flex-col items-center"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.08, type: 'spring', stiffness: 200, damping: 20 }}
          >
            <RankBadge rank={e!.rank} size={place === 0 ? 'lg' : 'md'} />
            <span className={`mt-1.5 max-w-full truncate px-1 font-display text-sm font-bold ${e!.me ? 'text-glow' : 'text-white'}`}>{e!.name}</span>
            <span className="num text-xs text-dim">
              {e!.score.toLocaleString()} {e!.unit}
            </span>
            <div
              className="mt-2 grid w-full place-items-start justify-center rounded-t-[6px] pt-2"
              style={{
                height: p.h,
                background: `linear-gradient(180deg, ${p.col}33, ${p.col}08)`,
                boxShadow: `inset 0 1px 0 ${p.col}aa`,
              }}
            >
              <span className="font-display text-2xl font-bold" style={{ color: p.col }}>
                {p.label}
              </span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

export const rankColor = (r: Rank) => RANK_HEX[r];
