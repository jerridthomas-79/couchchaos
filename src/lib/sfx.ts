// Synthesized sound effects (Web Audio, no audio files). Played by the TV only.
import { Store } from './store';

export type SoundName =
  | 'pop' // someone joined
  | 'blip' // someone locked in
  | 'tick' // countdown, last seconds
  | 'tickUrgent'
  | 'go' // answering starts
  | 'whoosh' // round intro
  | 'jingle'
  | 'drumroll'
  | 'ding' // the right answer
  | 'boing' // a fake fooled someone
  | 'chaching' // scores
  | 'fanfare'; // winner

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private volume = 0.7;
  private timers = new Set<number>();
  /** True once the browser lets us make sound (needs one click/keypress on most browsers). */
  readonly ready = new Store(false);

  private ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.out = this.ctx.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(this.ctx.destination);
    this.ctx.onstatechange = () => this.ready.set(this.ctx?.state === 'running');
    this.ready.set(this.ctx.state === 'running');
    return this.ctx;
  }

  /** Call from a user gesture (click/keypress) to allow sound. */
  unlock(): Promise<void> {
    const ctx = this.ensure();
    return ctx && ctx.state !== 'running' ? ctx.resume() : Promise.resolve();
  }

  /** Listen for the first click/keypress anywhere on the page. */
  installUnlock() {
    this.ensure();
    const go = () => void this.unlock();
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  /** Play a sound now or after `delayMs` (cancelled by `cancel()`). */
  play(name: SoundName, delayMs = 0) {
    if (this.volume <= 0) return;
    if (delayMs > 0) {
      const t = window.setTimeout(() => {
        this.timers.delete(t);
        this.play(name);
      }, delayMs);
      this.timers.add(t);
      return;
    }
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    SOUNDS[name](this, ctx.currentTime + 0.01);
  }

  /** Drop any scheduled sounds (e.g. the screen changed). */
  cancel() {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
  }

  // ---- building blocks ----
  tone(t0: number, dur: number, freq: number, o: { type?: Wave; to?: number; gain?: number; attack?: number; vibrato?: number } = {}) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 7;
      depth.gain.value = o.vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.05);
    }
    const peak = o.gain ?? 0.25;
    const a = o.attack ?? 0.006;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.out!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(t0: number, dur: number, o: { gain?: number; from?: number; to?: number; q?: number } = {}) {
    const ctx = this.ctx!;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = o.q ?? 1.2;
    f.frequency.setValueAtTime(o.from ?? 1200, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.out!);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);
const C5 = NOTE(3), E5 = NOTE(7), G5 = NOTE(10), C6 = NOTE(15), G4 = NOTE(-2), E6 = NOTE(19);

const SOUNDS: Record<SoundName, (s: Sfx, t: number) => void> = {
  pop: (s, t) => s.tone(t, 0.14, 520, { to: 980, gain: 0.3 }),
  blip: (s, t) => {
    s.tone(t, 0.08, 880, { type: 'triangle', gain: 0.22 });
    s.tone(t + 0.06, 0.1, 1320, { type: 'triangle', gain: 0.22 });
  },
  tick: (s, t) => s.tone(t, 0.05, 1050, { type: 'square', gain: 0.06 }),
  tickUrgent: (s, t) => s.tone(t, 0.07, 1400, { type: 'square', gain: 0.1 }),
  go: (s, t) => {
    s.tone(t, 0.12, C5, { type: 'triangle', gain: 0.25 });
    s.tone(t + 0.1, 0.22, G5, { type: 'triangle', gain: 0.25 });
  },
  whoosh: (s, t) => s.noise(t, 0.6, { from: 300, to: 3500, gain: 0.25 }),
  jingle: (s, t) => [C5, E5, G5, C6].forEach((f, i) => s.tone(t + i * 0.11, i === 3 ? 0.5 : 0.16, f, { type: 'triangle', gain: 0.22 })),
  drumroll: (s, t) => {
    for (let i = 0; i < 40; i++) s.noise(t + i * 0.05, 0.06, { from: 180, q: 0.8, gain: 0.08 + (i / 40) * 0.18 });
  },
  ding: (s, t) => {
    s.tone(t, 1.2, C6, { gain: 0.28 });
    s.tone(t, 0.9, E6, { gain: 0.12 });
    s.tone(t + 0.12, 1.2, G5 * 2, { gain: 0.14 });
  },
  boing: (s, t) => {
    s.tone(t, 0.28, 392, { type: 'triangle', to: 370, gain: 0.22, vibrato: 6 });
    s.tone(t + 0.3, 0.5, 349, { type: 'triangle', to: 300, gain: 0.22, vibrato: 8 });
  },
  chaching: (s, t) => {
    for (let i = 0; i < 6; i++) s.tone(t + i * 0.07, 0.09, 700 + i * 140, { type: 'square', gain: 0.07 });
    s.tone(t + 0.45, 0.6, C6, { gain: 0.2 });
  },
  fanfare: (s, t) => {
    const notes = [G4, C5, E5, G5];
    notes.forEach((f, i) => s.tone(t + i * 0.14, 0.18, f, { type: 'sawtooth', gain: 0.1 }));
    [C5, E5, G5, C6].forEach((f) => s.tone(t + 0.6, 1.4, f, { type: 'sawtooth', gain: 0.07, attack: 0.03 }));
  },
};

export const sfx = new Sfx();
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];
