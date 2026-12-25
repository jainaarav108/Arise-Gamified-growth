import { useMemo, useRef, useState } from 'react';

export interface Point {
  date: string;
  value: number;
}

const W = 340;
const H = 190;
const PAD = { l: 34, r: 14, t: 22, b: 26 };
const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' });
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** "Nice" round steps for the value axis. */
function ticks(min: number, max: number): number[] {
  const span = Math.max(1, max - min);
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = lo; v < max + step; v += step) out.push(Math.round(v * 100) / 100);
  if (out.length < 2) out.push(lo + step);
  return out;
}

/**
 * One series over time: 2px line, 8px points with a surface ring, recessive grid,
 * the best value and the latest value labelled, tap or hover for any point.
 */
export function LineChart({ points, unit, color = '#5ce1ff', label }: { points: Point[]; unit: string; color?: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const g = useMemo(() => {
    if (!points.length) return null;
    const t0 = new Date(`${points[0].date}T12:00:00`).getTime();
    const t1 = new Date(`${points[points.length - 1].date}T12:00:00`).getTime();
    const vals = points.map((p) => p.value);
    const yt = ticks(Math.min(...vals) * 0.9, Math.max(...vals));
    const y0 = yt[0];
    const y1 = yt[yt.length - 1];
    const x = (d: string) =>
      points.length === 1 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((new Date(`${d}T12:00:00`).getTime() - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - y0) / Math.max(1e-9, y1 - y0)) * (H - PAD.t - PAD.b);
    const xy = points.map((p) => ({ ...p, cx: x(p.date), cy: y(p.value) }));
    const best = xy.reduce((b, p, i) => (p.value >= xy[b].value ? i : b), 0);
    return { xy, yt, y, best };
  }, [points]);

  if (!g) return <p className="py-8 text-center text-sm text-dim">No sessions logged yet. Log one to start the chart.</p>;

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const sx = ((clientX - r.left) / r.width) * W;
    let best = 0;
    g.xy.forEach((p, i) => {
      if (Math.abs(p.cx - sx) < Math.abs(g.xy[best].cx - sx)) best = i;
    });
    setHover(best);
  };
  const h = hover !== null ? g.xy[hover] : null;
  const last = g.xy[g.xy.length - 1];
  const path = g.xy.map((p, i) => `${i ? 'L' : 'M'}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');

  return (
    <div ref={box} className="relative select-none" onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${label}: ${points.map((p) => `${fmtDate(p.date)} ${fmtNum(p.value)} ${unit}`).join(', ')}`}>
        {g.yt.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={g.y(t)} y2={g.y(t)} stroke="rgba(255,255,255,.07)" strokeWidth="1" />
            <text x={PAD.l - 6} y={g.y(t) + 3.5} textAnchor="end" fontSize="10" fill="#8a94a6" fontFamily="JetBrains Mono">
              {fmtNum(t)}
            </text>
          </g>
        ))}
        <text x={PAD.l} y={H - 8} fontSize="10" fill="#8a94a6" fontFamily="Inter Tight">
          {fmtDate(g.xy[0].date)}
        </text>
        {g.xy.length > 1 && (
          <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="10" fill="#8a94a6" fontFamily="Inter Tight">
            {fmtDate(last.date)}
          </text>
        )}
        {h && <line x1={h.cx} x2={h.cx} y1={PAD.t} y2={H - PAD.b} stroke="rgba(255,255,255,.25)" strokeWidth="1" strokeDasharray="3 3" />}
        <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {g.xy.map((p, i) => (
          <circle key={i} cx={p.cx} cy={p.cy} r={hover === i ? 5.5 : 4} fill={color} stroke="#0e131b" strokeWidth="2" />
        ))}
        {/* direct labels: best and latest only */}
        <text x={g.xy[g.best].cx} y={g.xy[g.best].cy - 10} textAnchor={g.xy[g.best].cx > W - 50 ? 'end' : g.xy[g.best].cx < PAD.l + 30 ? 'start' : 'middle'} fontSize="10.5" fontWeight="700" fill="#e8edf5" fontFamily="JetBrains Mono">
          {g.best === g.xy.length - 1 ? `${fmtNum(last.value)} best` : `${fmtNum(g.xy[g.best].value)} best`}
        </text>
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 w-max whitespace-nowrap rounded-[6px] bg-raised px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-white/10"
          style={{ left: `${(h.cx / W) * 100}%`, transform: `translateX(${h.cx > W * 0.6 ? '-105%' : '5%'})` }}
        >
          <div className="text-dim">{fmtDate(h.date)}</div>
          <div className="num font-bold text-ink">
            {fmtNum(h.value)} {unit}
          </div>
        </div>
      )}
    </div>
  );
}
