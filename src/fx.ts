/** Sound effects + vibration. Everything is synthesized: no audio files to download. */
import type { SystemEvent } from './game/types';

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

const readFlag = (k: string, def: string) => {
  try {
    return localStorage.getItem(k) ?? def;
  } catch {
    return def;
  }
};
const muted = () => readFlag('arise-muted', '0') === '1';

export function audio(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function noise(a: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  const t = a.currentTime + start;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function whoosh(start: number, dur: number, from: number, to: number, vol = 0.08) {
  const a = audio();
  if (!a) return;
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 3;
  const t = a.currentTime + start;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + dur + 0.05);
}

const vibrate = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {
    /* iOS has no vibration API */
  }
};

const play = (fn: () => void) => {
  if (!muted()) fn();
};

export const sfx = {
  tap() {
    play(() => tone(880, 0, 0.07, 'triangle', 0.06));
    vibrate(8);
  },
  tab() {
    play(() => {
      tone(620, 0, 0.06, 'sine', 0.05);
      tone(930, 0.03, 0.08, 'sine', 0.04);
    });
    vibrate(6);
  },
  complete() {
    play(() => {
      tone(660, 0, 0.12, 'triangle');
      tone(990, 0.07, 0.2, 'triangle');
      tone(1320, 0.12, 0.25, 'sine', 0.05);
    });
    vibrate(25);
  },
  undo() {
    play(() => tone(520, 0, 0.12, 'triangle', 0.07, 330));
    vibrate(10);
  },
  /** System window opening. */
  system() {
    play(() => {
      whoosh(0, 0.35, 400, 3000, 0.06);
      tone(523, 0.05, 0.25, 'sine', 0.1);
      tone(784, 0.15, 0.3, 'sine', 0.1);
      tone(1046, 0.25, 0.5, 'sine', 0.1);
    });
    vibrate([30, 40, 30]);
  },
  levelUp() {
    play(() => {
      whoosh(0, 0.5, 300, 5000, 0.07);
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.08, 0.45, 'square', 0.045));
      tone(1568, 0.45, 0.8, 'triangle', 0.06);
    });
    vibrate([40, 30, 40, 30, 80]);
  },
  rankUp() {
    play(() => {
      whoosh(0, 0.8, 200, 6000, 0.09);
      // brass-like power chord swell, then a bright resolve
      [147, 220, 294].forEach((f) => tone(f, 0, 1.2, 'sawtooth', 0.05));
      [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.5 + i * 0.09, 0.9, 'square', 0.04));
      tone(1760, 0.95, 1.2, 'triangle', 0.05);
    });
    vibrate([60, 40, 60, 40, 150]);
  },
  danger() {
    play(() => {
      tone(180, 0, 0.35, 'sawtooth', 0.08);
      tone(140, 0.3, 0.5, 'sawtooth', 0.08);
      tone(180, 0.75, 0.35, 'sawtooth', 0.06);
      whoosh(0, 1.1, 2000, 200, 0.05);
    });
    vibrate([100, 60, 200]);
  },
  coin() {
    play(() => {
      tone(1320, 0, 0.08, 'square', 0.04);
      tone(1980, 0.07, 0.28, 'square', 0.04);
      tone(2640, 0.12, 0.2, 'sine', 0.03);
    });
    vibrate(20);
  },
  shimmer() {
    play(() => {
      [1046, 1318, 1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.05, 0.4, 'sine', 0.035));
      whoosh(0, 0.6, 3000, 8000, 0.03);
    });
    vibrate([15, 30, 15]);
  },
  allocate() {
    play(() => tone(440, 0, 0.15, 'triangle', 0.07, 880));
    vibrate(12);
  },
  error() {
    play(() => tone(160, 0, 0.18, 'square', 0.05));
    vibrate([30, 30, 30]);
  },
  guild() {
    play(() => {
      [294, 370, 440].forEach((f) => tone(f, 0, 0.5, 'triangle', 0.05));
      tone(587, 0.18, 0.6, 'triangle', 0.06);
    });
    vibrate([20, 20, 40]);
  },
};

export function feedback(events: SystemEvent[]) {
  const kinds = new Set(events.map((e) => e.kind));
  if (kinds.has('penalty')) sfx.danger();
  else if (kinds.has('rankUp')) sfx.rankUp();
  else if (kinds.has('levelUp')) sfx.levelUp();
  else if (kinds.has('shieldUsed') || kinds.has('itemUsed')) sfx.shimmer();
  else if (kinds.has('dailyClear') || kinds.has('penaltyCleared')) sfx.system();
  else if (kinds.has('purchase')) sfx.coin();
}
