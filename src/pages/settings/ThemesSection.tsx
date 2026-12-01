import type { CSSProperties } from 'react';
import { uid } from '@/core/ids';
import { exportTheme, importTheme, PRESETS, WALLPAPERS } from '@/core/themes';
import type { Prefs, SavedTheme } from '@/core/types';
import { pickFile, saveFile } from '@/platform/files';
import { update } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button, Card } from '@/ui/kit';
import { toast } from '@/ui/toast';

const apply = (t: SavedTheme) => update(`Apply theme “${t.name}”`, w => { w.prefs.theme = t.theme; w.prefs.accent = t.accent; w.prefs.look = { ...t.look, wallImage: t.look.wall === 'image' ? w.prefs.look.wallImage : '' }; });
const isActive = (p: Prefs, t: SavedTheme) => p.theme === t.theme && p.accent.toLowerCase() === t.accent.toLowerCase() && p.look.card === t.look.card && p.look.radius === t.look.radius && p.look.wall === t.look.wall && p.look.bgLight === t.look.bgLight && p.look.bgDark === t.look.bgDark;

function Preview({ t }: { t: SavedTheme }) {
  const dark = t.theme === 'dark' || t.theme === 'amoled';
  const wall = WALLPAPERS.find(w => w.id === t.look.wall)?.css;
  const bg = wall || (dark ? t.look.bgDark || (t.theme === 'amoled' ? '#000' : '#0f0f11') : t.look.bgLight || '#f3f3f4');
  const vars = { '--p-side': t.look.sidebar || (dark ? '#0b0b0d' : '#ececee'), '--p-bg': bg, '--p-card': dark ? '#1d1d21' : '#ffffff', '--p-acc': t.accent } as CSSProperties;
  return <div className="sw-prev" style={vars}><i /><i /></div>;
}

export function ThemesSection({ p }: { p: Prefs }) {
  const saveCurrent = () => {
    const name = `My theme ${p.themes.length + 1}`;
    update('Save theme', w => { w.prefs.themes.push({ id: uid(), name, theme: w.prefs.theme, accent: w.prefs.accent, look: { ...w.prefs.look, wallImage: '' } }); });
    toast('Theme saved', { icon: 'wand', body: `“${name}” is in your themes. Export it to share.` });
  };
  const importFile = async () => {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    try {
      const t = importTheme(await f.text(), uid);
      update('Import theme', w => { w.prefs.themes.push(t); });
      apply(t);
      toast('Theme imported', { icon: 'wand', body: t.name });
    } catch (e) { toast('Couldn’t import theme', { icon: 'info', body: e instanceof Error ? e.message : 'Invalid file.' }); }
  };
  const setWall = (id: string) => update('Change wallpaper', w => { w.prefs.look.wall = id; });
  const ownImage = async () => {
    const f = await pickFile('image/*');
    if (!f) return;
    if (f.size > 4_000_000) { toast('Image too large', { icon: 'img', body: 'Choose an image under 4 MB.' }); return; }
    const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
    update('Set wallpaper image', w => { w.prefs.look.wall = 'image'; w.prefs.look.wallImage = url; });
  };

  return (
    <>
      <Card title="Theme presets" icon="wand">
        <p className="small muted" style={{ marginBottom: 12 }}>One click changes colours, background, cards and corners. Ctrl+Z switches back.</p>
        <div className="theme-grid">
          {PRESETS.map(t => (
            <button key={t.id} type="button" className="theme-card" aria-pressed={isActive(p, t)} onClick={() => apply(t)}>
              <Preview t={t} /><span className="nm"><i className="dot" style={{ ['--c' as string]: t.accent }} />{t.name}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Your themes" icon="star" className="mt" action={<div className="row"><Button size="sm" icon="ul" onClick={() => void importFile()}>Import</Button><Button size="sm" variant="primary" icon="plus" onClick={saveCurrent}>Save current</Button></div>}>
        {p.themes.length === 0 ? <p className="small muted">Customise colours below, then save your look here. Export a theme to share it with friends.</p> : (
          <div className="theme-grid">
            {p.themes.map(t => (
              <div key={t.id} className="theme-card" aria-pressed={isActive(p, t)}>
                <button type="button" className="plain-btn" style={{ width: '100%' }} onClick={() => apply(t)}><Preview t={t} /></button>
                <span className="nm">
                  <input className="input sm" style={{ flex: 1, height: 26 }} value={t.name} aria-label="Theme name" onChange={e => { const v = e.target.value; update('Rename theme', w => { const x = w.prefs.themes.find(y => y.id === t.id); if (x) x.name = v; }); }} />
                  <Button size="sm" variant="ghost" iconOnly icon="dl" title="Export theme file" onClick={() => saveFile(`${t.name.replace(/[^\w -]/g, '')}.studentos-theme.json`, exportTheme(t), 'application/json')} />
                  <Button size="sm" variant="ghost" iconOnly icon="trash" title="Delete theme" onClick={() => update('Delete theme', w => { w.prefs.themes = w.prefs.themes.filter(x => x.id !== t.id); })} />
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card title="Wallpaper" icon="img" className="mt">
        <div className="wall-grid">
          {WALLPAPERS.map(w => (
            <button key={w.id || 'none'} type="button" className="wall-opt" style={{ ['--w' as string]: w.css || undefined }} aria-pressed={p.look.wall === w.id} onClick={() => setWall(w.id)} title={w.animated ? `${w.name} (animated)` : w.name}>
              <span>{w.name}{w.animated ? ' ✦' : ''}</span>
            </button>
          ))}
          <button type="button" className="wall-opt" style={{ ['--w' as string]: p.look.wallImage ? `url("${p.look.wallImage}") center/cover` : undefined }} aria-pressed={p.look.wall === 'image'} onClick={() => void ownImage()} title="Use your own picture">
            {!p.look.wallImage && <Icon name="plus" />}<span>Your image</span>
          </button>
        </div>
      </Card>
    </>
  );
}
