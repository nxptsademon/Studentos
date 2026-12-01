/** Ambient sounds generated live with Web Audio — no audio files needed, works offline. */
import { audio } from '@/platform/sound';
import { createStore, useStore } from '@/state/createStore';
import type { IconName } from '@/ui/icons';

export type SoundKey = 'rain' | 'ocean' | 'cafe' | 'brown' | 'white' | 'lofi';
export const SOUNDS: readonly { key: SoundKey; label: string; icon: IconName }[] = [
  { key: 'rain', label: 'Rain', icon: 'rain' }, { key: 'ocean', label: 'Ocean waves', icon: 'waves' }, { key: 'cafe', label: 'Café murmur', icon: 'coffee' },
  { key: 'brown', label: 'Brown noise', icon: 'wind' }, { key: 'white', label: 'White noise', icon: 'gauge' }, { key: 'lofi', label: 'Lo-fi pad', icon: 'music' }
];

const store = createStore<{ on: SoundKey[]; vol: number }>({ on: [], vol: 0.5 });
export const useAmbient = () => useStore(store, s => s);
const nodes = new Map<SoundKey, { stop: () => void }>();
let master: GainNode | null = null;

function noise(ac: AudioContext, kind: 'white' | 'pink' | 'brown'): AudioBufferSourceNode {
  const len = ac.sampleRate * 3, b = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let l = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; }
      else d[i] = w * 0.35;
    }
  }
  const src = ac.createBufferSource();
  src.buffer = b;
  src.loop = true;
  return src;
}

function make(k: SoundKey): { stop: () => void } | null {
  const ac = audio();
  if (!ac) return null;
  if (!master) { master = ac.createGain(); master.gain.value = store.get().vol; master.connect(ac.destination); }
  const out = ac.createGain();
  out.gain.value = 0;
  out.connect(master);
  const parts: AudioScheduledSourceNode[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  const flt = (type: BiquadFilterType, f: number, q = 0.7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const lfoGain = (target: GainNode, rate: number, depth: number) => { const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = rate; lg.gain.value = depth; lfo.connect(lg).connect(target.gain); lfo.start(); parts.push(lfo); };

  if (k === 'white' || k === 'brown') { const n = noise(ac, k); n.connect(out); n.start(); parts.push(n); }
  if (k === 'rain') {
    const n = noise(ac, 'pink'); n.connect(flt('highpass', 400)).connect(flt('lowpass', 6000)).connect(out); n.start(); parts.push(n);
    timer = setInterval(() => {
      const t = ac.currentTime;
      for (let i = 0; i < 6; i++) {
        const o = ac.createOscillator(), g = ac.createGain(), st = t + Math.random() * 0.5;
        o.frequency.value = 1800 + Math.random() * 2600;
        g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.012, st + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.05);
        o.connect(g).connect(out); o.start(st); o.stop(st + 0.06);
      }
    }, 500);
  }
  if (k === 'ocean') { const n = noise(ac, 'brown'), g = ac.createGain(); g.gain.value = 0.5; lfoGain(g, 0.09, 0.45); n.connect(flt('lowpass', 900)).connect(g).connect(out); n.start(); parts.push(n); }
  if (k === 'cafe') {
    const n = noise(ac, 'pink'), g = ac.createGain(); g.gain.value = 0.9; lfoGain(g, 0.3, 0.25); n.connect(flt('bandpass', 500, 0.5)).connect(g).connect(out); n.start(); parts.push(n);
    timer = setInterval(() => {
      if (Math.random() >= 0.35) return;
      const t = ac.currentTime, o = ac.createOscillator(), gg = ac.createGain();
      o.frequency.value = 2400 + Math.random() * 1600; gg.gain.setValueAtTime(0.02, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(gg).connect(out); o.start(t); o.stop(t + 0.45);
    }, 1400);
  }
  if (k === 'lofi') {
    const chords = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]];
    let i = 0;
    const lp = flt('lowpass', 1100); lp.connect(out);
    const play = () => {
      const t = ac.currentTime;
      chords[i++ % 4]!.forEach((f, j) => [1, 1.003].forEach(det => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = f * det;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.6); g.gain.linearRampToValueAtTime(0.035, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 3.4);
        o.connect(g).connect(lp); o.start(t + j * 0.03); o.stop(t + 3.5);
      }));
    };
    play();
    timer = setInterval(play, 3000);
  }
  out.gain.linearRampToValueAtTime(1, ac.currentTime + 1.2);
  return {
    stop: () => {
      try { out.gain.linearRampToValueAtTime(0, ac.currentTime + 0.5); } catch { /* ignore */ }
      clearInterval(timer);
      setTimeout(() => parts.forEach(p => { try { p.stop(); } catch { /* already stopped */ } }), 600);
    }
  };
}

export const ambient = {
  toggle(k: SoundKey): boolean {
    const on = store.get().on;
    if (on.includes(k)) { nodes.get(k)?.stop(); nodes.delete(k); store.set(s => ({ ...s, on: s.on.filter(x => x !== k) })); return true; }
    const n = make(k);
    if (!n) return false;
    nodes.set(k, n);
    store.set(s => ({ ...s, on: [...s.on, k] }));
    return true;
  },
  setVolume(v: number) { store.set(s => ({ ...s, vol: v })); if (master) master.gain.value = v; }
};
