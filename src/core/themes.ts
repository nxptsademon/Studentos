/** Theme presets and wallpapers. A theme = mode + accent + appearance. */
import { defaultAppearance } from './prefs';
import type { Appearance, SavedTheme, ThemeMode } from './types';

export interface Wallpaper { id: string; name: string; css: string; animated?: boolean; dark?: boolean }
export const WALLPAPERS: readonly Wallpaper[] = [
  { id: '', name: 'None', css: '' },
  { id: 'dawn', name: 'Dawn', css: 'linear-gradient(135deg,#ffd6a5 0%,#ffadad 45%,#bdb2ff 100%)' },
  { id: 'mint', name: 'Mint', css: 'linear-gradient(135deg,#d4fc79 0%,#96e6a1 100%)' },
  { id: 'peach', name: 'Peach', css: 'linear-gradient(120deg,#fccb90 0%,#d57eeb 100%)' },
  { id: 'paper', name: 'Paper', css: 'radial-gradient(circle at 1px 1px,rgba(0,0,0,.09) 1px,transparent 0) 0 0/18px 18px,#f6f5f2' },
  { id: 'ocean', name: 'Ocean', css: 'linear-gradient(160deg,#0f2027 0%,#203a43 50%,#2c5364 100%)', dark: true },
  { id: 'dusk', name: 'Dusk', css: 'linear-gradient(160deg,#2b1055 0%,#7597de 100%)', dark: true },
  { id: 'ember', name: 'Ember', css: 'radial-gradient(circle at 80% 10%,#ff5b14 0,transparent 45%),radial-gradient(circle at 10% 90%,#7c2d12 0,transparent 50%),#120a07', dark: true },
  { id: 'graphite', name: 'Graphite', css: 'radial-gradient(circle at 1px 1px,rgba(255,255,255,.08) 1px,transparent 0) 0 0/18px 18px,#0d0d0f', dark: true },
  { id: 'aurora', name: 'Aurora', css: 'linear-gradient(120deg,#0b1d3a,#123c69,#ac3b61,#ff5b14,#123c69,#0b1d3a)', animated: true, dark: true },
  { id: 'sunset', name: 'Sunset', css: 'linear-gradient(120deg,#ff9a8b,#ff6a88,#ff99ac,#fcb69f,#ffecd2,#ff9a8b)', animated: true },
  { id: 'lagoon', name: 'Lagoon', css: 'linear-gradient(120deg,#00c6fb,#005bea,#43e97b,#38f9d7,#00c6fb)', animated: true },
  { id: 'calm', name: 'Calm', css: 'linear-gradient(120deg,#e0eafc,#cfdef3,#f5f7fa,#e0c3fc,#e0eafc)', animated: true }
];

const L = (p: Partial<Appearance>): Appearance => ({ ...defaultAppearance(), ...p });
export const PRESETS: readonly SavedTheme[] = [
  { id: 'studentos', name: 'StudentOS', theme: 'system', accent: '#ff5b14', look: L({}) },
  { id: 'midnight', name: 'Midnight', theme: 'amoled', accent: '#ff6a2b', look: L({ card: 'outline', shadow: 'none' }) },
  { id: 'paper', name: 'Paper', theme: 'light', accent: '#18181b', look: L({ bgLight: '#f6f5f2', card: 'outline', radius: 6, shadow: 'none', font: 'serif', wall: 'paper' }) },
  { id: 'nordic', name: 'Nordic', theme: 'dark', accent: '#88c0d0', look: L({ bgDark: '#2e3440', sidebar: '#272c36', radius: 10 }) },
  { id: 'sunset', name: 'Sunset glass', theme: 'light', accent: '#e11d74', look: L({ card: 'glass', radius: 18, wall: 'sunset' }) },
  { id: 'forest', name: 'Forest', theme: 'dark', accent: '#4ade80', look: L({ bgDark: '#0c1410', sidebar: '#0f1a14' }) },
  { id: 'ocean', name: 'Deep ocean', theme: 'dark', accent: '#38bdf8', look: L({ card: 'glass', radius: 16, wall: 'ocean' }) },
  { id: 'lavender', name: 'Lavender', theme: 'light', accent: '#7c3aed', look: L({ bgLight: '#f5f3ff', sidebar: '#ede9fe', radius: 16, card: 'elevated' }) },
  { id: 'bold', name: 'Bold mono', theme: 'light', accent: '#2563eb', look: L({ card: 'elevated', radius: 4, shadow: 'strong', density: 'compact' }) }
];

/** Serialise / validate a theme file (shareable JSON). */
export function exportTheme(t: SavedTheme): string { return JSON.stringify({ studentosTheme: 1, ...t }, null, 2); }
export function importTheme(text: string, newId: () => string): SavedTheme {
  const raw = JSON.parse(text) as Partial<SavedTheme> & { studentosTheme?: number };
  const modes: ThemeMode[] = ['system', 'light', 'dark', 'amoled'];
  if (!raw || raw.studentosTheme !== 1 || typeof raw.accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(raw.accent)) throw new Error('This is not a StudentOS theme file.');
  return {
    id: newId(), name: String(raw.name ?? 'Imported theme').slice(0, 40), theme: modes.includes(raw.theme as ThemeMode) ? raw.theme as ThemeMode : 'system', accent: raw.accent,
    look: { ...defaultAppearance(), ...(raw.look ?? {}), wallImage: '' }
  };
}
