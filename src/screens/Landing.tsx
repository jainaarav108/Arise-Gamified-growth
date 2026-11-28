import { motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { Icon } from '../components/icons';
import { sfx } from '../fx';

/** The gate: a vertical rift of light with embers rising out of it. Canvas 2D, pauses when hidden. */
function GateArt() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    type P = { x: number; y: number; v: number; r: number; a: number; warm: boolean };
    const spawn = (anyY: boolean): P => ({
      x: w / 2 + (Math.random() - 0.5) * Math.min(w, 420) * Math.random(),
      y: anyY ? Math.random() * h : h * (0.55 + Math.random() * 0.45),
      v: 0.25 + Math.random() * 0.9,
      r: 0.6 + Math.random() * 1.8,
      a: 0.2 + Math.random() * 0.7,
      warm: Math.random() < 0.18,
    });
    const ps: P[] = Array.from({ length: 90 }, () => spawn(true));
    let last = 0;

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const pulse = 0.85 + Math.sin(t / 900) * 0.15;

      // outer haze
      const g1 = ctx.createRadialGradient(cx, h * 0.42, 0, cx, h * 0.42, Math.max(w, h) * 0.6);
      g1.addColorStop(0, `rgba(92,225,255,${0.16 * pulse})`);
      g1.addColorStop(0.5, 'rgba(77,124,255,0.05)');
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      // the rift: a tall lens of light
      const rw = Math.min(w * 0.09, 46) * pulse;
      const top = h * 0.04;
      const bot = h * 0.86;
      const mid = (top + bot) / 2;
      const lg = ctx.createLinearGradient(cx - rw, 0, cx + rw, 0);
      lg.addColorStop(0, 'rgba(92,225,255,0)');
      lg.addColorStop(0.42, 'rgba(92,225,255,0.55)');
      lg.addColorStop(0.5, 'rgba(240,252,255,0.98)');
      lg.addColorStop(0.58, 'rgba(92,225,255,0.55)');
      lg.addColorStop(1, 'rgba(92,225,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.quadraticCurveTo(cx + rw * 2, mid, cx, bot);
      ctx.quadraticCurveTo(cx - rw * 2, mid, cx, top);
      ctx.fill();
      // hot core line
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, top + 20);
      ctx.lineTo(cx, bot - 20);
      ctx.stroke();

      // embers (time-based, so they rise at the same speed on 60 Hz and 120 Hz screens)
      const dt = last ? Math.min(50, t - last) / 16.67 : 1;
      last = t;
      for (const p of ps) {
        p.y -= p.v * dt;
        p.x += Math.sin((p.y + t * 0.05) / 40) * 0.25 * dt;
        if (p.y < -10) Object.assign(p, spawn(false));
        const fade = Math.min(1, p.y / (h * 0.3));
        ctx.fillStyle = p.warm ? `rgba(255,181,71,${p.a * fade})` : `rgba(168,238,255,${p.a * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    if (reduce) draw(0);
    else raf = requestAnimationFrame(loop);
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

const FACTS = [
  { icon: 'quests', text: 'Daily quests' },
  { icon: 'status', text: '5 stats · 6 ranks' },
  { icon: 'lock', text: 'Miss one: Penalty Zone' },
];

export default function Landing({ onDemo, secondary }: { onDemo: () => void; secondary?: { label: string; onClick: () => void } }) {
  const rise = (d: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: d, duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  });
  return (
    <div className="relative h-full overflow-hidden">
      <GateArt />
      {/* bottom fade so text reads */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-void via-void/85 to-transparent" />

      <div className="safe-top safe-bottom relative mx-auto flex h-full max-w-md flex-col px-5">
        <motion.p {...rise(0.1)} className="pt-2 text-center font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-glow/80">
          The System has chosen you
        </motion.p>

        <div className="flex-1" />

        <motion.h1
          initial={{ opacity: 0, letterSpacing: '0.6em', filter: 'blur(8px)' }}
          animate={{ opacity: 1, letterSpacing: '0.16em', filter: 'blur(0px)' }}
          transition={{ delay: 0.25, duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          className="text-center font-display text-[clamp(56px,19vw,92px)] font-bold leading-none text-white"
          style={{ textShadow: '0 0 40px rgba(92,225,255,.45)' }}
        >
          ARISE
        </motion.h1>

        <motion.p {...rise(0.6)} className="mx-auto mt-4 max-w-[22rem] text-center text-lg leading-snug text-ink/90">
          Level up in real life. Clear your daily quests, train five stats and climb from E-Rank to S.
        </motion.p>

        <motion.ul {...rise(0.75)} className="mt-5 flex flex-wrap justify-center gap-2">
          {FACTS.map((f) => (
            <li key={f.text} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-sm text-ink/85 ring-1 ring-white/10">
              <Icon name={f.icon} size={15} className={f.icon === 'lock' ? 'text-danger' : 'text-glow'} />
              {f.text}
            </li>
          ))}
        </motion.ul>

        <motion.div {...rise(0.9)} className="mt-7 space-y-3 pb-4">
          <button className="btn-solid w-full !py-3.5 !text-base" onClick={() => (sfx.tap(), onDemo())}>
            Try the demo <Icon name="arrow" size={18} />
          </button>
          {secondary && (
            <button className="btn w-full !py-3.5" onClick={() => (sfx.tap(), secondary.onClick())}>
              {secondary.label}
            </button>
          )}
          <p className="text-center text-sm text-dim">No account needed for the demo. It saves on this device.</p>
        </motion.div>
      </div>
    </div>
  );
}
