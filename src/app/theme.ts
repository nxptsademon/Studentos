/** Applies appearance preferences to the document root as classes and CSS variables. */
import { useEffect, useState } from 'react';
import { WALLPAPERS } from '@/core/themes';
import type { Prefs } from '@/core/types';

const FONTS: Record<string, string> = {
  system: "'Segoe UI Variable Text', 'Segoe UI', system-ui, -apple-system, sans-serif",
  inter: "Inter, 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
  serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  mono: "'Cascadia Mono', Consolas, ui-monospace, monospace",
  rounded: "'Nunito', 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
};
export const FONT_OPTIONS = Object.keys(FONTS);

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return dark;
}

/** Pick black or white text for a given background colour. */
export function inkFor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1]!, 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#0b0b0d' : '#ffffff';
}

export function applyTheme(prefs: Prefs, systemDark: boolean, root: HTMLElement = document.documentElement): void {
  const dark = prefs.theme === 'dark' || prefs.theme === 'amoled' || (prefs.theme === 'system' && systemDark);
  const look = prefs.look;
  root.classList.toggle('dark', dark);
  root.classList.toggle('amoled', prefs.theme === 'amoled');
  root.classList.toggle('contrast', prefs.contrast);
  root.classList.toggle('calm', prefs.reduceMotion || !look.effects);
  for (const d of ['compact', 'comfortable', 'spacious']) root.classList.toggle(`density-${d}`, look.density === d);
  root.dataset.card = look.card;
  root.dataset.shadow = look.shadow;
  const s = root.style;
  s.setProperty('--acc', prefs.accent);
  s.setProperty('--acc-ink', inkFor(prefs.accent));
  s.setProperty('--fs', `${prefs.fontSize}px`);
  s.setProperty('--radius', `${look.radius}px`);
  s.setProperty('--radius-2', `${Math.max(4, Math.round(look.radius * 0.75))}px`);
  s.setProperty('--radius-3', `${Math.max(3, Math.round(look.radius * 0.58))}px`);
  s.setProperty('--font', FONTS[look.font] ?? FONTS.system!);
  s.setProperty('--sidebar-w', `${prefs.nav.width}px`);
  const bg = dark ? look.bgDark : look.bgLight;
  if (bg) s.setProperty('--bg', bg); else s.removeProperty('--bg');
  if (look.sidebar) s.setProperty('--chrome', look.sidebar); else s.removeProperty('--chrome');
  const wall = look.wall === 'image' && look.wallImage ? `url("${look.wallImage}") center/cover no-repeat` : WALLPAPERS.find(w => w.id === look.wall)?.css ?? '';
  root.classList.toggle('has-wall', !!wall);
  root.classList.toggle('wall-anim', !!WALLPAPERS.find(w => w.id === look.wall)?.animated);
  if (wall) s.setProperty('--wall', wall); else s.removeProperty('--wall');
}

export function useApplyTheme(prefs: Prefs | undefined): void {
  const systemDark = useSystemDark();
  useEffect(() => { if (prefs) applyTheme(prefs, systemDark); }, [prefs, systemDark]);
}
