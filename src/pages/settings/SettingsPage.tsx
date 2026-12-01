import { useRef, useState, type ReactNode } from 'react';
import { iso } from '@/core/dates';
import { ACCENTS } from '@/core/prefs';
import { createEmptyWorkspace, createSampleWorkspace } from '@/core/seed';
import type { CardStyle, Density, Prefs, ThemeMode } from '@/core/types';
import { fromLegacyBackup, normalizeWorkspace, WorkspaceError } from '@/core/workspace';
import { navigate, useRoute } from '@/app/router';
import { FONT_OPTIONS } from '@/app/theme';
import { movePage, orderedPages } from '@/app/navOrder';
import { flush, replaceWorkspace, update, useApp, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Badge, Button, Card, Segmented, Switch } from '@/ui/kit';
import { toast } from '@/ui/toast';
import { SoundsSection } from './SoundsSection';
import { ThemesSection } from './ThemesSection';
import { BackupsCard } from './BackupsCard';
import { checkForUpdates } from '@/app/desktopServices';
import { isDesktop } from '@/platform/desktop';

const SECTIONS: readonly { id: string; label: string; icon: IconName }[] = [
  { id: 'appearance', label: 'Appearance', icon: 'wand' },
  { id: 'themes', label: 'Themes & wallpaper', icon: 'img' },
  { id: 'sounds', label: 'Sounds & alerts', icon: 'bell' },
  { id: 'dashboard', label: 'Dashboard & sidebar', icon: 'layout' },
  { id: 'data', label: 'Data & storage', icon: 'db' },
  { id: 'about', label: 'About', icon: 'info' }
];

function Pref({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="pref">
      <div><div className="t">{title}</div>{sub && <div className="s">{sub}</div>}</div>
      <div className="row">{children}</div>
    </div>
  );
}

/** Apply an undoable preference change. */
const setPref = (label: string, fn: (p: Prefs) => void) => update(label, w => fn(w.prefs));

function Appearance({ p }: { p: Prefs }) {
  return (
    <Card title="Appearance" icon="wand">
      <Pref title="Theme" sub="System follows your Windows light/dark setting.">
        <Segmented<ThemeMode> label="Theme" value={p.theme} onChange={v => setPref('Change theme', x => { x.theme = v; })}
          options={[{ value: 'system', label: 'System', icon: 'monitor' }, { value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }, { value: 'amoled', label: 'AMOLED' }]} />
      </Pref>
      <Pref title="Accent colour">
        <div className="swatches" role="group" aria-label="Accent colour">
          {ACCENTS.map(a => <button key={a.color} type="button" style={{ ['--c' as string]: a.color }} aria-pressed={p.accent.toLowerCase() === a.color} aria-label={a.name} title={a.name} onClick={() => setPref('Change accent', x => { x.accent = a.color; })} />)}
          <label className="btn sm" title="Custom colour">
            <Icon name="pen" size="sm" />Custom
            <input type="color" className="sr-only" value={p.accent} onChange={e => { const v = e.target.value; setPref('Change accent', x => { x.accent = v; }); }} />
          </label>
        </div>
      </Pref>
      <Pref title="Density" sub="Spacing between and inside items.">
        <Segmented<Density> label="Density" value={p.look.density} onChange={v => setPref('Change density', x => { x.look.density = v; })}
          options={[{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }, { value: 'spacious', label: 'Spacious' }]} />
      </Pref>
      <Pref title="Card style">
        <Segmented<CardStyle> label="Card style" value={p.look.card} onChange={v => setPref('Change card style', x => { x.look.card = v; })}
          options={[{ value: 'solid', label: 'Solid' }, { value: 'outline', label: 'Outline' }, { value: 'elevated', label: 'Elevated' }, { value: 'glass', label: 'Glass' }]} />
      </Pref>
      <Pref title="Font">
        <select className="input" aria-label="Font" value={p.look.font} onChange={e => { const v = e.target.value; setPref('Change font', x => { x.look.font = v; }); }}>
          {FONT_OPTIONS.map(f => <option key={f} value={f}>{f === 'system' ? 'Segoe UI (system)' : f[0]!.toUpperCase() + f.slice(1)}</option>)}
        </select>
      </Pref>
      <Pref title="Text size" sub={`${p.fontSize}px`}>
        <input type="range" min={12} max={18} step={1} value={p.fontSize} aria-label="Text size" onChange={e => { const v = Number(e.target.value); setPref('Change text size', x => { x.fontSize = v; }); }} />
      </Pref>
      <Pref title="Corner radius" sub={`${p.look.radius}px`}>
        <input type="range" min={0} max={20} step={1} value={p.look.radius} aria-label="Corner radius" onChange={e => { const v = Number(e.target.value); setPref('Change corner radius', x => { x.look.radius = v; }); }} />
      </Pref>
      <Pref title="Animations" sub="Turn off for a calmer, faster interface.">
        <Switch label="Animations" checked={!p.reduceMotion} onChange={v => setPref('Toggle animations', x => { x.reduceMotion = !v; })} />
      </Pref>
      <Pref title="High contrast" sub="Stronger borders and secondary text.">
        <Switch label="High contrast" checked={p.contrast} onChange={v => setPref('Toggle high contrast', x => { x.contrast = v; })} />
      </Pref>
      <Pref title="24-hour clock">
        <Switch label="24-hour clock" checked={p.clock24} onChange={v => setPref('Toggle 24-hour clock', x => { x.clock24 = v; })} />
      </Pref>
    </Card>
  );
}

function DashboardPrefs({ p }: { p: Prefs }) {
  return (
    <Card title="Dashboard & sidebar" icon="layout">
      <Pref title="Greeting" sub="Show “Good morning, …” on the dashboard.">
        <Switch label="Greeting" checked={p.greeting} onChange={v => setPref('Toggle greeting', x => { x.greeting = v; })} />
      </Pref>
      <Pref title="Name in greeting" sub="Leave empty to use your profile name.">
        <input className="input" value={p.greetName} maxLength={40} placeholder="Your name" aria-label="Name in greeting" onChange={e => { const v = e.target.value; setPref('Change greeting name', x => { x.greetName = v; }); }} />
      </Pref>
      <Pref title="Daily quote">
        <Switch label="Daily quote" checked={p.quotes} onChange={v => setPref('Toggle quotes', x => { x.quotes = v; })} />
      </Pref>
      <Pref title="Lock dashboard layout" sub="Prevents accidental changes to widgets.">
        <Switch label="Lock dashboard layout" checked={p.dashLocked} onChange={v => setPref(v ? 'Lock dashboard' : 'Unlock dashboard', x => { x.dashLocked = v; })} />
      </Pref>
      <Pref title="Collapsed sidebar" sub="Show icons only.">
        <Switch label="Collapsed sidebar" checked={p.nav.collapsed} onChange={v => setPref('Toggle sidebar', x => { x.nav.collapsed = v; })} />
      </Pref>
      <div className="pref" style={{ alignItems: 'flex-start' }}>
        <div><div className="t">Sidebar pages</div><div className="s">Reorder or hide pages. Settings always stays available.</div></div>
        <div className="navlist">
          {orderedPages(p.nav).map((pg, i, all) => (
            <div key={pg.id} className="navlist-row">
              <Icon name={pg.icon} size="sm" /><span style={{ flex: 1 }}>{pg.label}</span>
              <Button size="sm" variant="ghost" iconOnly icon="left" className="rot90" title={`Move ${pg.label} up`} disabled={i === 0} onClick={() => setPref('Reorder sidebar', x => { x.nav.order = movePage(x.nav, pg.id, -1); })} />
              <Button size="sm" variant="ghost" iconOnly icon="right" className="rot90" title={`Move ${pg.label} down`} disabled={i === all.length - 1} onClick={() => setPref('Reorder sidebar', x => { x.nav.order = movePage(x.nav, pg.id, 1); })} />
              <Switch label={`Show ${pg.label}`} checked={pg.id === 'settings' || !p.nav.hidden.includes(pg.id)}
                onChange={v => { if (pg.id !== 'settings') setPref(v ? 'Show page' : 'Hide page', x => { x.nav.hidden = v ? x.nav.hidden.filter(h => h !== pg.id) : [...x.nav.hidden, pg.id]; }); }} />
            </div>
          ))}
        </div>
      </div>
      <Pref title="Start page" sub="Opens when StudentOS starts.">
        <select className="input" aria-label="Start page" value={p.startPage} onChange={e => { const v = e.target.value; setPref('Change start page', x => { x.startPage = v; }); }}>
          {orderedPages(p.nav).filter(pg => pg.id !== 'settings').map(pg => <option key={pg.id} value={pg.id}>{pg.label}</option>)}
        </select>
      </Pref>
      <Pref title="Sidebar width" sub={`${p.nav.width}px`}>
        <input type="range" min={208} max={320} step={4} value={p.nav.width} aria-label="Sidebar width" onChange={e => { const v = Number(e.target.value); setPref('Resize sidebar', x => { x.nav.width = v; }); }} />
      </Pref>
    </Card>
  );
}

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function DataPrefs() {
  const ws = useWorkspace(w => w);
  const location = useApp(s => s.location);
  const kind = useApp(s => s.storage);
  const save = useApp(s => s.save);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState<'sample' | 'empty' | null>(null);

  const exportBackup = async () => {
    await flush();
    download(`studentos-backup-${iso()}.json`, JSON.stringify(ws, null, 2));
    toast('Backup exported', { icon: 'dl', body: 'Keep it somewhere safe, e.g. OneDrive.' });
  };

  const importBackup = async (file: File) => {
    try {
      const raw: unknown = JSON.parse(await file.text());
      const isDesktopFormat = typeof raw === 'object' && raw !== null && 'schemaVersion' in raw;
      const next = isDesktopFormat ? normalizeWorkspace(raw, createSampleWorkspace) : fromLegacyBackup(raw, createSampleWorkspace);
      replaceWorkspace(next);
      toast('Backup imported', { icon: 'ul', body: `${next.subjects.length} subjects · ${next.tasks.length} tasks · ${next.notes.length} notes` });
    } catch (e) {
      const msg = e instanceof SyntaxError ? 'The file is not valid JSON.' : e instanceof WorkspaceError ? e.message : 'The file could not be read.';
      toast('Import failed', { icon: 'info', body: msg, ttl: 7000 });
    }
  };

  return (
    <Card title="Data & storage" icon="db">
      <Pref title="Storage" sub={kind === 'desktop' ? 'Saved on this PC, offline. Each save is atomic and the previous version is kept as a backup.' : 'Running in a browser — data is stored in this browser only.'}>
        <Badge tone={save.state === 'error' ? 'bad' : 'ok'}>{save.state === 'error' ? 'Save failed' : save.state === 'saving' ? 'Saving…' : 'Saved'}</Badge>
      </Pref>
      {location && <div className="path" style={{ margin: '0 0 6px' }}>{location}</div>}
      {save.state === 'error' && <p className="small" style={{ color: 'var(--bad)' }}>{save.error}</p>}
      <Pref title="Export backup" sub="Download everything as one JSON file.">
        <Button icon="dl" onClick={() => void exportBackup()}>Export</Button>
      </Pref>
      <Pref title="Import backup" sub="Replaces this workspace. Accepts desktop backups and backups from the StudentOS web app.">
        <Button icon="ul" onClick={() => fileRef.current?.click()}>Import…</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Backup file"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importBackup(f); }} />
      </Pref>
      <Pref title="Start over" sub="Replace everything with an empty workspace or the demo student. Your theme and settings are kept. Export a backup first.">
        {confirmReset ? (
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(null)}>Cancel</Button>
            <Button variant="danger" icon="reset" onClick={() => { const fresh = confirmReset === 'empty' ? createEmptyWorkspace(ws.profile.name) : createSampleWorkspace(); replaceWorkspace({ ...fresh, prefs: ws.prefs }); setConfirmReset(null); toast(confirmReset === 'empty' ? 'Workspace cleared' : 'Sample data restored', { icon: 'reset' }); navigate('dashboard'); }}>{confirmReset === 'empty' ? 'Yes, clear everything' : 'Yes, load sample data'}</Button>
          </>
        ) : <><Button icon="trash" onClick={() => setConfirmReset('empty')}>Start fresh…</Button><Button icon="reset" onClick={() => setConfirmReset('sample')}>Sample data…</Button></>}
      </Pref>
    </Card>
  );
}

function About({ p }: { p: Prefs }) {
  return (
    <Card title="About StudentOS" icon="info">
      <Pref title="Version" sub="Desktop app built with Tauri 2, React and TypeScript."><span className="mono">{__APP_VERSION__}</span>{isDesktop() && <Button size="sm" icon="refresh" onClick={() => void checkForUpdates(true)}>Check for updates</Button>}</Pref>
      {isDesktop() && <Pref title="Install updates automatically" sub="Checks GitHub once a day and offers new versions."><Switch label="Automatic updates" checked={p.updates.auto} onChange={v => update('Toggle automatic updates', w => { w.prefs.updates.auto = v; })} /></Pref>}
      <Pref title="Keyboard shortcuts">
        <span className="small muted"><kbd>Ctrl</kbd> <kbd>K</kbd> Search · <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>K</kbd> Calculator · <kbd>Ctrl</kbd> <kbd>/</kbd> All shortcuts</span>
      </Pref>
    </Card>
  );
}

export function SettingsPage() {
  const prefs = useWorkspace(w => w.prefs);
  const { section } = useRoute();
  const [active, setActive] = useState(section && SECTIONS.some(s => s.id === section) ? section : 'appearance');
  return (
    <div className="page">
      <div className="page-head"><div><h1>Settings</h1><p>Make StudentOS yours. Every change can be undone with Ctrl+Z.</p></div></div>
      <div className="settings">
        <nav aria-label="Settings sections">
          {SECTIONS.map(s => (
            <button key={s.id} type="button" className="nav-item" aria-current={active === s.id ? 'page' : undefined} onClick={() => setActive(s.id)}>
              <Icon name={s.icon} /><span>{s.label}</span>
            </button>
          ))}
        </nav>
        <div>
          {active === 'appearance' && <Appearance p={prefs} />}
          {active === 'themes' && <ThemesSection p={prefs} />}
          {active === 'sounds' && <SoundsSection p={prefs} />}
          {active === 'dashboard' && <DashboardPrefs p={prefs} />}
          {active === 'data' && <><DataPrefs /><div className="mt" /><BackupsCard p={prefs} /></>}
          {active === 'about' && <About p={prefs} />}
        </div>
      </div>
    </div>
  );
}
