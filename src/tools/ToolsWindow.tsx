/**
 * The small always-on-top "StudentOS Tools" window (Ctrl+Shift+K): calculator, focus timer and quick add.
 * It never writes the workspace itself — it reads snapshots the main window shares and sends commands back.
 */
import { useEffect, useState } from 'react';
import { applyTheme } from '@/app/theme';
import { clock, initialTimer, label, progress, remaining, type TimerState } from '@/core/focusTimer';
import { defaultPrefs } from '@/core/prefs';
import type { Prefs } from '@/core/types';
import { emitTo, isDesktop, showMainWindow } from '@/platform/desktop';
import { Icon } from '@/ui/Icon';
import { Button, ProgressBar, Segmented } from '@/ui/kit';
import { Calculator } from './Calculator';

import { SNAPSHOT_KEY, TIMER_KEY } from './snapshot';

function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback; } catch { return fallback; }
}

export function ToolsWindow() {
  const [prefs, setPrefs] = useState<Prefs>(() => read(SNAPSHOT_KEY, defaultPrefs()));
  const [timer, setTimer] = useState<TimerState>(() => read(TIMER_KEY, initialTimer()));
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<'calc' | 'timer' | 'add'>('calc');
  const [pinned, setPinned] = useState(true);
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');

  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefs, dark);
    document.documentElement.classList.remove('has-wall');
  }, [prefs]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SNAPSHOT_KEY) setPrefs(read(SNAPSHOT_KEY, defaultPrefs()));
      if (e.key === TIMER_KEY) setTimer(read(TIMER_KEY, initialTimer()));
    };
    window.addEventListener('storage', onStorage);
    const iv = setInterval(() => setNow(Date.now()), 500);
    return () => { window.removeEventListener('storage', onStorage); clearInterval(iv); };
  }, []);

  const pin = async () => {
    if (!isDesktop()) return;
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setAlwaysOnTop(!pinned);
    setPinned(!pinned);
  };
  const close = async () => { if (!isDesktop()) return; const { getCurrentWindow } = await import('@tauri-apps/api/window'); await getCurrentWindow().close(); };
  const cmd = (action: 'toggle' | 'reset' | 'skip') => void emitTo('main', 'tools-cmd', { action });
  const add = () => { if (!text.trim()) return; void emitTo('main', 'quick-add-text', text.trim()); setSent(text.trim()); setText(''); };

  return (
    <div className="tools-win">
      <header className="tools-bar" data-tauri-drag-region>
        <span className="logo" data-tauri-drag-region><Icon name="cap" /></span>
        <b data-tauri-drag-region>Tools</b><span className="spacer" data-tauri-drag-region />
        <button type="button" className={`tb-btn${pinned ? ' on' : ''}`} title={pinned ? 'Always on top (click to unpin)' : 'Pin on top of other windows'} onClick={() => void pin()}><Icon name="pin" size="sm" /></button>
        <button type="button" className="tb-btn" title="Open StudentOS" onClick={() => void showMainWindow()}><Icon name="home" size="sm" /></button>
        <button type="button" className="tb-btn" title="Close" onClick={() => void close()}><Icon name="x" size="sm" /></button>
      </header>
      <div className="tools-tabs">
        <Segmented label="Tool" value={tab} onChange={setTab} options={[{ value: 'calc', label: 'Calculator', icon: 'calc' }, { value: 'timer', label: 'Timer', icon: 'timer' }, { value: 'add', label: 'Add task', icon: 'plus' }]} />
      </div>
      <main className="tools-body">
        {tab === 'calc' && <Calculator compact />}
        {tab === 'timer' && (
          <div className="col-gap" style={{ alignItems: 'center', textAlign: 'center', paddingTop: 20 }}>
            <span className="muted small">{label(timer)}</span>
            <span className="mono" style={{ fontSize: 52, fontWeight: 600, letterSpacing: '-0.03em' }}>{clock(remaining(timer, prefs, now))}</span>
            <div style={{ width: '100%' }}><ProgressBar value={progress(timer, prefs, now) * 100} label="Timer progress" /></div>
            <div className="row">
              <Button variant="accent" icon={timer.running ? 'pause' : 'play'} onClick={() => cmd('toggle')}>{timer.running ? 'Pause' : 'Start'}</Button>
              <Button iconOnly icon="reset" title="Reset" onClick={() => cmd('reset')} />
              <Button iconOnly icon="skip" title="Skip" onClick={() => cmd('skip')} />
            </div>
            <span className="faint tiny">The timer runs in StudentOS — this is a remote control.</span>
          </div>
        )}
        {tab === 'add' && (
          <div className="col-gap">
            <label className="quickadd" style={{ margin: 0 }}><Icon name="plus" size="sm" />
              <input autoFocus value={text} placeholder="Physics homework fri 5pm" aria-label="Quick add task" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} /></label>
            <Button variant="primary" icon="check" disabled={!text.trim()} onClick={add}>Add task</Button>
            {sent && <p className="small muted"><Icon name="check" size="sm" /> Added “{sent}”</p>}
            <p className="faint tiny">Tip: press Ctrl+Shift+Space anywhere in Windows to add a task in StudentOS.</p>
          </div>
        )}
      </main>
    </div>
  );
}
