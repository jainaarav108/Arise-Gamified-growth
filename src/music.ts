/**
 * Background music: an original dark-epic loop generated live with Web Audio,
 * in the spirit of anime battle OSTs (minor key, driving arpeggios, pads, pulse drums).
 * No audio files, so it works offline and costs nothing to download.
 */
import { audio, noise } from './fx';

const BPM = 96;
const STEP = 60 / BPM / 4; // 16th note
const LOOKAHEAD = 0.12;

// D minor. Section A: Dm – B♭ – F – C   Section B: Gm – Dm – B♭ – A
const N = (n: number) => 440 * 2 ** ((n - 69) / 12); // MIDI → Hz
const CHORDS: number[][] = [
  [50, 53, 57], [46, 50, 53], [41, 45, 48], [48, 52, 55],
  [50, 53, 57], [46, 50, 53], [41, 45, 48], [48, 52, 55],
  [43, 46, 50], [50, 53, 57], [46, 50, 53], [45, 49, 52],
  [43, 46, 50], [50, 53, 57], [46, 50, 53], [45, 49, 52],
];
const ARP = [0, 1, 2, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1];
const KICK_A = [0, 6, 8, 11];
const KICK_B = [0, 3, 6, 8, 10, 11, 14];

class Music {
  private master: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private playing = false;
  private unlocked = false;

  get enabled() {
    try {
      return localStorage.getItem('arise-music') !== '0';
    } catch {
      return true;
    }
  }
  get volume() {
    try {
      return Number(localStorage.getItem('arise-music-vol') ?? '0.5');
    } catch {
      return 0.5;
    }
  }

  setEnabled(on: boolean) {
    try {
      localStorage.setItem('arise-music', on ? '1' : '0');
    } catch {
      /* private mode */
    }
    if (on) this.start();
    else this.stop();
  }

  setVolume(v: number) {
    try {
      localStorage.setItem('arise-music-vol', String(v));
    } catch {
      /* private mode */
    }
    if (this.master && ctx()) this.master.gain.setTargetAtTime(this.level(), ctx()!.currentTime, 0.1);
  }

  /** Browsers only allow sound after a tap. Call this from the first tap. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.enabled && document.visibilityState === 'visible') this.start();
  }

  start() {
    if (this.playing || !this.unlocked) return;
    const a = audio();
    if (!a) return;
    if (!this.master) this.build(a);
    this.master!.gain.cancelScheduledValues(a.currentTime);
    this.master!.gain.setValueAtTime(0, a.currentTime);
    this.master!.gain.linearRampToValueAtTime(this.level(), a.currentTime + 2);
    this.playing = true;
    this.nextTime = a.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const a = ctx();
    if (a && this.master) {
      this.master.gain.cancelScheduledValues(a.currentTime);
      this.master.gain.setTargetAtTime(0, a.currentTime, 0.15);
    }
  }

  private level() {
    return 0.35 * Math.max(0, Math.min(1, this.volume));
  }

  private build(a: AudioContext) {
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    this.master = a.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp).connect(a.destination);
    // dotted-eighth echo for the arpeggio: the "epic" shimmer
    this.delayIn = a.createGain();
    const delay = a.createDelay(1);
    delay.delayTime.value = STEP * 3;
    const fb = a.createGain();
    fb.gain.value = 0.35;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500;
    this.delayIn.connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    lp.connect(this.master);
  }

  private schedule() {
    const a = ctx();
    if (!a) return;
    while (this.nextTime < a.currentTime + LOOKAHEAD) {
      this.playStep(a, this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % (16 * CHORDS.length);
    }
  }

  private playStep(a: AudioContext, step: number, t: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = CHORDS[bar];
    const sectionB = bar >= 8;
    const out = this.master!;

    // pad: on each bar
    if (s === 0) for (const n of chord) this.pad(a, N(n + 12), t, STEP * 16, out);
    // bass: driving eighths
    if (s % 2 === 0) this.pluck(a, N(chord[0] - 12), t, STEP * 1.8, 'triangle', sectionB ? 0.16 : 0.13, out);
    // arpeggio
    const tones = [...chord, chord[0] + 12, chord[1] + 12].map((n) => n + 12);
    const arpNote = tones[ARP[s] % tones.length];
    this.pluck(a, N(arpNote), t, STEP * 0.9, 'square', sectionB ? 0.035 : 0.028, out, true);
    // lead hook in section B
    if (sectionB && (s === 0 || s === 6 || s === 12)) this.pluck(a, N(chord[s === 6 ? 1 : s === 12 ? 2 : 0] + 24), t, STEP * 5, 'sawtooth', 0.025, out, true);
    // drums
    if ((sectionB ? KICK_B : KICK_A).includes(s)) this.kick(a, t, out);
    if (s === 4 || s === 12) this.snare(a, t, sectionB ? 0.12 : 0.07, out);
    if (s % 2 === 1) this.hat(a, t, s % 4 === 3 ? 0.03 : 0.018, out);
  }

  private pad(a: AudioContext, f: number, t: number, dur: number, out: AudioNode) {
    const g = a.createGain();
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.6);
    g.gain.setValueAtTime(0.03, t + dur - 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    for (const detune of [-8, 8]) {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    lp.connect(g).connect(out);
  }

  private pluck(a: AudioContext, f: number, t: number, dur: number, type: OscillatorType, vol: number, out: AudioNode, echo = false) {
    const o = a.createOscillator();
    const g = a.createGain();
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(type === 'triangle' ? 600 : 3200, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + dur);
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(out);
    if (echo && this.delayIn) g.connect(this.delayIn);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private kick(a: AudioContext, t: number, out: AudioNode) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.32);
  }

  private snare(a: AudioContext, t: number, vol: number, out: AudioNode) {
    const src = a.createBufferSource();
    src.buffer = noise(a);
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.2);
  }

  private hat(a: AudioContext, t: number, vol: number, out: AudioNode) {
    const src = a.createBufferSource();
    src.buffer = noise(a);
    const f = a.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.06);
  }
}

const ctx = () => audio();
export const music = new Music();

// pause when the app goes to the background, resume when it comes back
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') music.stop();
    else if (music.enabled) music.start();
  });
  const first = () => {
    music.unlock();
    window.removeEventListener('pointerdown', first);
  };
  window.addEventListener('pointerdown', first);
}
