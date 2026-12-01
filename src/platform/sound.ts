/**
 * Alert sounds, synthesized with Web Audio so they work offline and need no files.
 * The AudioContext is unlocked on the first click or key press (Windows also allows
 * autoplay for StudentOS — see `additionalBrowserArgs` in tauri.conf.json).
 */
import type { AlertSound } from '@/core/types';

export type SoundId = AlertSound;

export const SOUND_OPTIONS: readonly { id: SoundId; label: string; desc: string }[] = [
  { id: 'chime', label: 'Chime', desc: 'Bright three-note chime' },
  { id: 'bell', label: 'Bell', desc: 'Warm ringing bell' },
  { id: 'marimba', label: 'Marimba', desc: 'Soft wooden notes' },
  { id: 'harp', label: 'Harp', desc: 'Gentle rising arpeggio' },
  { id: 'digital', label: 'Digital', desc: 'Classic digital beeps' },
  { id: 'pop', label: 'Pop', desc: 'Short, quiet pop' },
  { id: 'alarm', label: 'Alarm', desc: 'Loud, repeats until noticed' },
  { id: 'none', label: 'Silent', desc: 'No sound' }
];

let ctx: AudioContext | null = null;

export function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Unlock audio on the first user gesture so later alerts can play. */
export function unlockAudioOnGesture(): void {
  if (typeof window === 'undefined') return;
  const unlock = () => { audio(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

type Wave = OscillatorType;
function tone(ac: AudioContext, out: AudioNode, f: number, at: number, len: number, peak: number, type: Wave = 'sine', attack = 0.01) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + len + 0.05);
}

/** Play an alert sound. `volume` is 0–1. Returns the sound's length in seconds. */
export function playSound(id: SoundId, volume = 0.7): number {
  if (id === 'none' || volume <= 0) return 0;
  const ac = audio();
  if (!ac) return 0;
  const out = ac.createGain();
  out.gain.value = Math.min(1, Math.max(0, volume));
  out.connect(ac.destination);
  const t = ac.currentTime + 0.02;
  switch (id) {
    case 'chime': [659.3, 784, 1046.5].forEach((f, i) => tone(ac, out, f, t + i * 0.14, 0.7, 0.22)); return 1;
    case 'bell': [523.3, 1046.5, 1568, 2093].forEach((f, i) => tone(ac, out, f, t, 2.2 - i * 0.4, [0.25, 0.12, 0.06, 0.03][i]!, 'sine', 0.005)); return 2.2;
    case 'marimba': [523.3, 659.3, 784, 659.3].forEach((f, i) => { tone(ac, out, f, t + i * 0.16, 0.35, 0.3, 'sine', 0.003); tone(ac, out, f * 4, t + i * 0.16, 0.08, 0.05, 'sine', 0.002); }); return 0.9;
    case 'harp': [392, 493.9, 587.3, 784, 987.8].forEach((f, i) => tone(ac, out, f, t + i * 0.09, 1.2, 0.16, 'triangle', 0.005)); return 1.6;
    case 'digital': [0, 0.18, 0.36].forEach(d => tone(ac, out, 1760, t + d, 0.1, 0.12, 'square', 0.002)); return 0.5;
    case 'pop': tone(ac, out, 880, t, 0.12, 0.25, 'sine', 0.002); tone(ac, out, 1320, t + 0.05, 0.1, 0.12, 'sine', 0.002); return 0.2;
    case 'alarm':
      for (let r = 0; r < 4; r++) [0, 0.12, 0.24, 0.36].forEach(d => tone(ac, out, d % 0.24 ? 1046.5 : 1318.5, t + r * 0.9 + d, 0.1, 0.22, 'square', 0.003));
      return 3.6;
  }
  return 0;
}

/** Backwards-compatible short chime used by the timer. */
export const chime = (kind: 'done' | 'soft' = 'soft') => playSound(kind === 'done' ? 'chime' : 'pop', 0.6);
