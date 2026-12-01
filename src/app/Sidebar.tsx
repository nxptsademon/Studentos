import { useMemo } from 'react';
import { today } from '@/core/dates';
import { level, xp } from '@/core/stats';
import { update, useApp, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/kit';
import { visiblePages } from './navOrder';
import { navigate, openSearch, useRoute } from './router';

function SaveIndicator() {
  const save = useApp(s => s.save);
  const kind = useApp(s => s.storage);
  const where = kind === 'desktop' ? 'Saved on this PC' : 'Saved in browser';
  if (save.state === 'error') return <div className="savestate error" title={save.error}><i />Not saved — retrying</div>;
  if (save.state === 'saving') return <div className="savestate saving"><i />Saving…</div>;
  return <div className="savestate" title={save.at ? new Date(save.at).toLocaleTimeString() : undefined}><i /><span className="lbl">{where}</span></div>;
}

export function Sidebar() {
  const { page } = useRoute();
  const ws = useWorkspace(w => w);
  const collapsed = ws.prefs.nav.collapsed;
  const dueToday = useMemo(() => ws.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due <= today()).length, [ws.tasks]);
  const lv = useMemo(() => level(xp(ws)), [ws]);

  const groups = [
    { id: 'plan', label: 'Plan' },
    { id: 'study', label: 'Study' },
    { id: 'you', label: 'You' },
    { id: 'system', label: '' }
  ] as const;

  return (
    <nav className="sidebar" aria-label="Main">
      <button type="button" className="search" onClick={() => openSearch()} title="Search (Ctrl+K)"><Icon name="search" size="sm" /><span>Search</span><kbd>Ctrl K</kbd></button>
      {groups.map(g => (
        <div key={g.id}>
          {g.label ? <div className="nav-label">{g.label}</div> : <div className="nav-sep" />}
          {visiblePages(ws.prefs.nav).filter(p => p.group === g.id).map(p => (
            <button key={p.id} type="button" className="nav-item" aria-current={page === p.id ? 'page' : undefined}
              onClick={() => navigate(p.id)} title={collapsed ? p.label : undefined}>
              <Icon name={p.icon} /><span>{p.label}</span>
              {p.id === 'tasks' && dueToday > 0 && <em className="count" aria-label={`${dueToday} due`}>{dueToday}</em>}
            </button>
          ))}
        </div>
      ))}
      <div className="side-foot">
        <div className="xp">
          <div className="row small"><b>Level {lv.level}</b><span className="spacer" /><span className="faint mono">{lv.into}/{lv.need} XP</span></div>
          <div style={{ marginTop: 8 }}><ProgressBar value={lv.pct} label="Level progress" /></div>
        </div>
        <div className="row">
          <SaveIndicator />
          <span className="spacer" />
          <button type="button" className="btn ghost sm icon-only" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => update('Toggle sidebar', d => { d.prefs.nav.collapsed = !collapsed; })}>
            <Icon name={collapsed ? 'right' : 'left'} size="sm" />
          </button>
        </div>
      </div>
    </nav>
  );
}
