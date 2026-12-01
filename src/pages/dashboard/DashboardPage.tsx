import { useState } from 'react';
import { DASHBOARD_TEMPLATES } from '@/core/prefs';
import type { Dashboard, Widget } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button, Segmented } from '@/ui/kit';
import { toast } from '@/ui/toast';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { add, move, moveTo, ordered, remove, resize, togglePin } from './layout';
import { WIDGETS, widgetDef } from './registry';

function editDash(label: string, fn: (d: Dashboard) => void) {
  update(label, w => {
    const d = w.prefs.dashboards.find(x => x.id === w.prefs.activeDash);
    if (d) fn(d);
  });
}
const setWidgets = (label: string, fn: (ws: Widget[]) => Widget[]) => editDash(label, d => { d.widgets = fn(d.widgets); });

function WidgetFrame({ w, editing, index, count, dragging, onDrag }: { w: Widget; editing: boolean; index: number; count: number; dragging: string | null; onDrag: (id: string | null) => void }) {
  const def = widgetDef(w.type);
  if (!def) return null;
  const Comp = def.component;
  return (
    <div className={`wg span-${w.w}${editing ? ' editing' : ''}${dragging === w.id ? ' dragging' : ''}`}
      draggable={editing} data-widget={w.type}
      onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', w.id); onDrag(w.id); }}
      onDragEnd={() => onDrag(null)}
      onDragOver={e => { if (editing && dragging && dragging !== w.id) e.preventDefault(); }}
      onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id && id !== w.id) setWidgets('Move widget', l => moveTo(l, id, w.id)); onDrag(null); }}>
      <ErrorBoundary title={`The ${def.name} widget failed to load`}>
        <Comp />
      </ErrorBoundary>
      {editing && (
        <div className="wg-tools" role="toolbar" aria-label={`${def.name} widget`}>
          <span className="wg-name"><Icon name="grip" size="sm" />{def.name}</span>
          <span className="spacer" />
          <Button size="sm" variant="ghost" iconOnly icon="left" title="Move earlier" disabled={index === 0} onClick={() => setWidgets('Move widget', l => move(l, w.id, -1))} />
          <Button size="sm" variant="ghost" iconOnly icon="right" title="Move later" disabled={index === count - 1} onClick={() => setWidgets('Move widget', l => move(l, w.id, 1))} />
          <Button size="sm" variant="ghost" iconOnly icon="minus" title="Narrower" disabled={w.w <= 3} onClick={() => setWidgets('Resize widget', l => resize(l, w.id, -1))} />
          <Button size="sm" variant="ghost" iconOnly icon="plus" title="Wider" disabled={w.w >= 12} onClick={() => setWidgets('Resize widget', l => resize(l, w.id, 1))} />
          <Button size="sm" variant="ghost" iconOnly icon="pin" title={w.pin ? 'Unpin' : 'Pin to top'} aria-pressed={w.pin} className={w.pin ? 'on' : ''} onClick={() => setWidgets(w.pin ? 'Unpin widget' : 'Pin widget', l => togglePin(l, w.id))} />
          <Button size="sm" variant="ghost" iconOnly icon="x" title="Remove widget" onClick={() => { setWidgets('Remove widget', l => remove(l, w.id)); toast(`${def.name} removed`, { icon: 'trash', body: 'Press Ctrl+Z to undo.' }); }} />
        </div>
      )}
    </div>
  );
}

function AddWidgets({ present }: { present: Set<string> }) {
  return (
    <div className="card add-widgets">
      <div className="card-head"><h2><Icon name="plus" size="sm" />Add widgets</h2><span className="faint small">Drag widgets to reorder · use the toolbar to resize, pin or remove</span></div>
      <div className="row wrap">
        {WIDGETS.map(def => (
          <Button key={def.type} size="sm" icon={def.icon} disabled={present.has(def.type)}
            onClick={() => setWidgets('Add widget', l => add(l, def.type, def.width))}>{def.name}</Button>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const prefs = useWorkspace(w => w.prefs);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const dash = prefs.dashboards.find(d => d.id === prefs.activeDash) ?? prefs.dashboards[0]!;
  const widgets = ordered(dash.widgets).filter(w => widgetDef(w.type));
  const locked = prefs.dashLocked;

  const addDashboard = (tpl: keyof typeof DASHBOARD_TEMPLATES) => {
    const t = DASHBOARD_TEMPLATES[tpl];
    const id = `${tpl}-${Date.now().toString(36)}`;
    update('Add dashboard', w => { w.prefs.dashboards.push({ id, name: t.name, widgets: t.widgets(), tpl }); w.prefs.activeDash = id; });
  };
  const resetDashboard = () => {
    const tpl = (dash.tpl && dash.tpl in DASHBOARD_TEMPLATES ? dash.tpl : 'main') as keyof typeof DASHBOARD_TEMPLATES;
    editDash('Reset dashboard', d => { d.widgets = DASHBOARD_TEMPLATES[tpl].widgets(); });
    toast('Dashboard reset', { icon: 'reset', body: 'Press Ctrl+Z to undo.' });
  };
  const deleteDashboard = () => {
    update('Delete dashboard', w => {
      w.prefs.dashboards = w.prefs.dashboards.filter(d => d.id !== dash.id);
      w.prefs.activeDash = w.prefs.dashboards[0]!.id;
    });
    toast(`“${dash.name}” deleted`, { icon: 'trash', body: 'Press Ctrl+Z to undo.' });
  };

  return (
    <div className="page dashboard">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>Your day at a glance{locked ? ' · layout locked' : ''}.</p>
        </div>
        <div className="row wrap">
          {prefs.dashboards.length > 1 && (
            <Segmented label="Dashboards" value={dash.id} options={prefs.dashboards.map(d => ({ value: d.id, label: d.name }))}
              onChange={id => update('Switch dashboard', w => { w.prefs.activeDash = id; })} />
          )}
          <Button icon={locked ? 'lock' : 'layout'} variant={editing ? 'primary' : 'default'} disabled={locked}
            title={locked ? 'Unlock the layout in Settings → Dashboard' : undefined}
            onClick={() => setEditing(e => !e)}>{editing ? 'Done' : 'Customize'}</Button>
        </div>
      </div>

      {editing && (
        <div className="dash-editbar card" role="region" aria-label="Dashboard editor">
          <div className="row wrap">
            <label className="row small" style={{ gap: 8 }}>
              <span className="muted">Name</span>
              <input className="input" value={dash.name} maxLength={40} aria-label="Dashboard name"
                onChange={e => { const v = e.target.value; editDash('Rename dashboard', d => { d.name = v || 'Dashboard'; }); }} />
            </label>
            <span className="spacer" />
            <Button size="sm" icon="plus" onClick={() => addDashboard('main')}>New dashboard</Button>
            <Button size="sm" icon="target" onClick={() => addDashboard('exam')}>Exam layout</Button>
            <Button size="sm" icon="reset" onClick={resetDashboard}>Reset</Button>
            <Button size="sm" icon="trash" variant="danger" disabled={prefs.dashboards.length < 2} onClick={deleteDashboard}>Delete</Button>
          </div>
        </div>
      )}

      {widgets.length === 0 ? (
        <div className="empty" style={{ minHeight: 240 }}>
          <Icon name="layout" /><b>This dashboard is empty</b>
          <span className="small">Add widgets to build your own view.</span>
          {!editing && <Button variant="primary" icon="plus" onClick={() => setEditing(true)}>Add widgets</Button>}
        </div>
      ) : (
        <div className="dash-grid">
          {widgets.map((w, i) => <WidgetFrame key={w.id} w={w} editing={editing} index={i} count={widgets.length} dragging={dragging} onDrag={setDragging} />)}
        </div>
      )}

      {editing && <AddWidgets present={new Set(dash.widgets.map(w => w.type))} />}
    </div>
  );
}
