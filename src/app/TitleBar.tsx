import { useEffect, useState } from 'react';
import { isDesktop, onMaximizeChange, windowAction } from '@/platform/desktop';
import { useApp } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { performUndo } from './actions';
import { navigate, toggleTools, useRoute } from './router';
import { timerText, useTimer } from '@/pages/focus/engine';
import { notify } from '@/platform/notify';
import { appStore } from '@/state/workspace';

/**
 * Custom Windows title bar. The window is frameless (see tauri.conf.json), so this
 * provides the drag region and the minimise / maximise / close buttons.
 */
export function TitleBar({ title }: { title: string }) {
  const desktop = isDesktop();
  const [maximized, setMaximized] = useState(false);
  const lastUndo = useApp(s => s.undo[s.undo.length - 1]?.label);
  const { s: tm, now } = useTimer();
  const { page } = useRoute();

  useEffect(() => {
    let off: (() => void) | undefined, alive = true;
    void onMaximizeChange(setMaximized).then(u => { if (alive) off = u; else u(); });
    return () => { alive = false; off?.(); };
  }, []);

  return (
    <header className="titlebar" data-tauri-drag-region onDoubleClick={e => { if (e.target === e.currentTarget) void windowAction('toggleMaximize'); }}>
      <div className="brand" data-tauri-drag-region>
        <span className="logo"><Icon name="cap" /></span>StudentOS
      </div>
      <div className="drag" data-tauri-drag-region>
        <span className="crumb" data-tauri-drag-region>{title}</span>
      </div>
      <div className="tb-actions">
        {tm.running && page !== 'focus' && <button type="button" className="timer-pill" onClick={() => navigate('focus')} title="Open Focus"><Icon name="timer" size="sm" />{timerText(tm, now)}</button>}
        <button type="button" className="tb-btn" onClick={performUndo} disabled={!lastUndo}
          title={lastUndo ? `Undo “${lastUndo}” (Ctrl+Z)` : 'Nothing to undo'} aria-label={lastUndo ? `Undo ${lastUndo}` : 'Nothing to undo'}>
          <Icon name="undo" size="sm" /><span>Undo</span>
        </button>
        <button type="button" className="tb-btn" onClick={() => toggleTools()} title="Calculator (Ctrl+Shift+K pops it out on top of other apps)" aria-label="Calculator">
          <Icon name="calc" size="sm" />
        </button>
        <button type="button" className="tb-btn" onClick={() => navigate('settings')} title="Settings (Ctrl+,)" aria-label="Settings">
          <Icon name="gear" size="sm" />
        </button>
      </div>
      {desktop && (
        <div className="wincontrols">
          <button type="button" aria-label="Minimise" onClick={() => void windowAction('minimize')}><Icon name="minimize" /></button>
          <button type="button" aria-label={maximized ? 'Restore' : 'Maximise'} onClick={() => void windowAction('toggleMaximize')}><Icon name={maximized ? 'restore' : 'maximize'} /></button>
          <button type="button" className="close" aria-label="Close" onClick={() => {
            if (appStore.get().ws?.prefs.closeToTray && !localStorage.getItem('studentos.trayTip')) {
              localStorage.setItem('studentos.trayTip', '1');
              void notify('StudentOS is still running', 'It stays in the system tray so your reminders and timer keep working. Right-click the tray icon to quit.');
            }
            void windowAction('close');
          }}><Icon name="x" /></button>
        </div>
      )}
    </header>
  );
}
