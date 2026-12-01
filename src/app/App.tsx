import { useEffect, useState } from 'react';
import { boot, useApp } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Spinner } from '@/ui/kit';
import { Toaster } from '@/ui/Toaster';
import { TaskEditorHost } from '@/pages/tasks/TaskEditor';
import { resumeTimer } from '@/pages/focus/engine';
import { startReminders } from '@/pages/reminders/engine';
import { toast } from '@/ui/toast';
import { ErrorBoundary } from './ErrorBoundary';
import { pageById, PAGES } from './pages';
import { navigate, openHelp, openSearch, useHelpOpen, useRoute, useSearchOpen, type PageId } from './router';
import { Onboarding } from './Onboarding';
import { ShortcutsHelp } from './ShortcutsHelp';
import { SearchPalette } from './SearchPalette';
import { useGlobalShortcuts } from './shortcuts';
import { Sidebar } from './Sidebar';
import { useApplyTheme } from './theme';
import { setCloseToTray } from '@/platform/desktop';
import { TitleBar } from './TitleBar';

let welcomed = false;

function SearchHost() {
  const open = useSearchOpen();
  const help = useHelpOpen();
  return <>{open && <SearchPalette onClose={() => openSearch(false)} />}{help && <ShortcutsHelp onClose={() => openHelp(false)} />}</>;
}

function Shell() {
  const { page } = useRoute();
  const def = pageById(page);
  const Page = def.component;
  const collapsed = useApp(s => s.ws!.prefs.nav.collapsed);
  return (
    <div className="shell">
      <TitleBar title={def.label} />
      <div className={`body${collapsed ? ' collapsed' : ''}`}>
        <Sidebar />
        <main className="content" id="main">
          <ErrorBoundary resetKey={page}>
            <Page key={page} />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export function App() {
  const status = useApp(s => s.status);
  const error = useApp(s => s.error);
  const prefs = useApp(s => s.ws?.prefs);
  const firstRun = useApp(s => s.firstRun);
  const [onboard, setOnboard] = useState(false);
  const closeToTray = prefs?.closeToTray;
  useEffect(() => { if (closeToTray !== undefined) void setCloseToTray(closeToTray).catch(() => undefined); }, [closeToTray]);
  useApplyTheme(prefs);
  useGlobalShortcuts();

  useEffect(() => {
    if (status !== 'ready') return;
    resumeTimer();
    startReminders();
    if (firstRun && !welcomed) { welcomed = true; setOnboard(true); }
  }, [status, firstRun]);

  // Respect the start page preference once, after loading.
  const startPage = prefs?.startPage;
  useEffect(() => {
    if (status === 'ready' && startPage && PAGES.some(p => p.id === startPage)) navigate(startPage as PageId);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === 'loading') {
    return <div className="center-screen"><div className="boot"><Spinner label="Opening your workspace" /><span className="small">Opening your workspace…</span></div></div>;
  }
  if (status === 'error') {
    return (
      <div className="center-screen">
        <div className="fatal card" role="alert">
          <div className="row"><Icon name="info" /><h2>StudentOS couldn’t open your workspace</h2></div>
          <p className="muted">Your file has not been changed. A backup copy is kept next to it as <span className="mono">workspace.backup.json</span>.</p>
          <pre>{error}</pre>
          <div className="row"><button type="button" className="btn primary" onClick={() => void boot()}>Try again</button></div>
        </div>
      </div>
    );
  }
  return (
    <ErrorBoundary title="StudentOS ran into a problem">
      <Shell />
      <TaskEditorHost />
      <SearchHost />
      {onboard && <Onboarding onDone={() => setOnboard(false)} />}
      <Toaster />
    </ErrorBoundary>
  );
}
