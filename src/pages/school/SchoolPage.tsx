import { useState } from 'react';
import { ago, fmt, today } from '@/core/dates';
import { applySchoolData, buildPlan, disconnect, newConnection, type PlanRow } from '@/integrations/engine';
import { getProvider, listProviders } from '@/integrations/registry';
import { FIELD_LABEL, type Provider, type SchoolData } from '@/integrations/types';
import { pickFiles } from '@/platform/files';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Badge, Button, Card, EmptyState, Spinner } from '@/ui/kit';
import { Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

type Dialog =
  | { kind: 'guide'; provider: Provider; connId?: string }
  | { kind: 'loading'; provider: Provider }
  | { kind: 'error'; provider: Provider; message: string }
  | { kind: 'preview'; provider: Provider; connId?: string; data: SchoolData; plan: PlanRow[] }
  | { kind: 'disconnect'; connId: string }
  | null;

function Preview({ provider, connId, data, initial, onClose }: { provider: Provider; connId?: string; data: SchoolData; initial: PlanRow[]; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [plan, setPlan] = useState(initial);
  const [label, setLabel] = useState(data.institution ? `${provider.name} · ${data.institution}` : provider.name);
  const included = plan.filter(p => p.target !== 'skip').length;
  const assignments = plan.reduce((a, p) => a + (p.target !== 'skip' ? p.course.assignments?.length ?? 0 : 0), 0) + (data.unassigned?.assignments.length ?? 0);
  const exams = plan.reduce((a, p) => a + (p.target !== 'skip' ? p.course.exams?.length ?? 0 : 0), 0) + (data.unassigned?.exams.length ?? 0);
  const go = () => {
    let stats = { created: 0, updated: 0, tasksNew: 0, tasksUpdated: 0, grades: 0, exams: 0, skipped: 0 };
    update(connId ? 'Sync school data' : 'Connect school', w => {
      let id = connId;
      if (!id) { const c = newConnection(provider.id, label.trim() || provider.name); w.integrations.connections.push(c); id = c.id; }
      stats = applySchoolData(w, id, data, plan);
    });
    toast(connId ? 'School data synced' : `Connected ${label}`, {
      icon: 'school', ttl: 7000,
      body: [stats.created && `${stats.created} new subject(s)`, stats.updated && `${stats.updated} updated`, stats.tasksNew && `${stats.tasksNew} new task(s)`, stats.exams && `${stats.exams} exam(s)`, 'Ctrl+Z to undo'].filter(Boolean).join(' · ')
    });
    onClose();
  };
  return (
    <Modal title={connId ? `Sync from ${provider.name}` : `Connect ${provider.name}`} onClose={onClose} wide
      footer={<><span className="faint small spacer">Nothing changes until you confirm · Ctrl+Z undoes the whole sync</span><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon="check" disabled={!included && !assignments && !exams} onClick={go}>{connId ? 'Sync' : 'Connect & import'}</Button></>}>
      <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
        {data.institution && <Badge><Icon name="school" size="sm" />{data.institution}</Badge>}
        {data.term && <Badge>{data.term.name || 'Term'} · {fmt(data.term.start)} – {fmt(data.term.end)}</Badge>}
        <Badge tone="ok">{included} course{included === 1 ? '' : 's'}</Badge>
        {assignments > 0 && <Badge>{assignments} assignment{assignments === 1 ? '' : 's'}</Badge>}
        {exams > 0 && <Badge>{exams} exam{exams === 1 ? '' : 's'}</Badge>}
      </div>
      {data.notes?.map(n => <p key={n} className="small muted" style={{ marginBottom: 8 }}>{n}</p>)}
      {!connId && (
        <label className="field" style={{ marginBottom: 12 }}><span className="field-label">Connection name</span>
          <input className="input" value={label} maxLength={60} onChange={e => setLabel(e.target.value)} /></label>
      )}
      {plan.length === 0 ? <EmptyState icon="book" title="No courses in this data">Assignments and exams will still be imported.</EmptyState> : (
        <div className="table-wrap">
          <table className="ttprev">
            <thead><tr><th>Course</th><th>Provided</th><th>Not provided — you fill in</th><th>Import as</th></tr></thead>
            <tbody>
              {plan.map((p, i) => (
                <tr key={p.course.extId}>
                  <td><b>{p.course.name}</b>{p.course.code && <div className="faint tiny">{p.course.code}</div>}</td>
                  <td><div className="chips">{p.provided.map(f => <span key={f} className="tag">{FIELD_LABEL[f]}</span>)}</div></td>
                  <td><div className="chips">{p.missing.map(f => <span key={f} className="tag missing">{FIELD_LABEL[f]}</span>)}</div></td>
                  <td>
                    <select className="input" aria-label={`Import ${p.course.name} as`} value={p.target} onChange={e => { const v = e.target.value; setPlan(pl => pl.map((x, j) => (j === i ? { ...x, target: v } : x))); }}>
                      <option value="new">New subject</option>
                      {ws.subjects.map(s => <option key={s.id} value={s.id}>Merge into {s.name}</option>)}
                      <option value="skip">Skip</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ marginTop: 10 }}>Synced fields become read-only and update on every sync. Anything not provided stays editable on the subject page.</p>
    </Modal>
  );
}

export function SchoolPage() {
  const ws = useWorkspace(w => w);
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const connections = ws.integrations.connections;

  const run = async (provider: Provider, connId?: string) => {
    let files: File[] = [];
    if (provider.kind === 'file') {
      files = await pickFiles(provider.accept ?? '*', provider.multiple ?? true);
      if (!files.length) return;
    }
    setDialog({ kind: 'loading', provider });
    try {
      const data = await provider.read(files, { profileEmail: ws.profile.email, today: today() });
      setDialog({ kind: 'preview', provider, connId, data, plan: buildPlan(ws, data, connId) });
    } catch (e) {
      setDialog({ kind: 'error', provider, message: e instanceof Error ? e.message : 'The data couldn’t be read.' });
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>School sync</h1><p>Import subjects, class times, assignments, grades and exams from your school’s systems. Works offline from exported files.</p></div>
      </div>

      <Card title="Connected" icon="link" className="mb">
        {connections.length === 0 ? <EmptyState icon="school" title="No school connected">Pick your school system below. You can preview everything before it’s imported.</EmptyState> : (
          <div className="list">
            {connections.map(c => {
              const p = getProvider(c.provider);
              return (
                <div key={c.id} className="li conn">
                  <span className="conn-ic"><Icon name={p?.icon ?? 'school'} /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="t">{c.label}</div>
                    <div className="s">{c.courses ?? 0} course(s) · last synced {c.lastSync ? ago(c.lastSync) : 'never'}{c.provided?.length ? ` · provides ${c.provided.map(f => FIELD_LABEL[f as keyof typeof FIELD_LABEL] ?? f).join(', ').toLowerCase()}` : ''}</div>
                  </div>
                  {p && <Button size="sm" icon="refresh" onClick={() => (p.kind === 'file' ? setDialog({ kind: 'guide', provider: p, connId: c.id }) : void run(p, c.id))}>Sync again</Button>}
                  <Button size="sm" variant="ghost" icon="x" onClick={() => setDialog({ kind: 'disconnect', connId: c.id })}>Disconnect</Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <h2 style={{ margin: '22px 0 10px' }}>Add a school system</h2>
      <div className="prov-grid">
        {listProviders().filter(p => p.available()).map(p => (
          <article key={p.id} className="card prov">
            <div className="row"><span className="conn-ic"><Icon name={p.icon} /></span><div style={{ flex: 1 }}><h3>{p.name}</h3><div className="faint tiny">{p.systems.join(' · ')}</div></div></div>
            <p className="small muted">{p.tagline}</p>
            <div className="chips">{p.provides.map(f => <span key={f} className="tag">{FIELD_LABEL[f]}</span>)}</div>
            <div className="row" style={{ marginTop: 'auto' }}>
              <span className="spacer" />
              <Button variant={p.kind === 'sandbox' ? 'default' : 'primary'} icon={p.kind === 'file' ? 'ul' : 'play'} onClick={() => (p.kind === 'file' ? setDialog({ kind: 'guide', provider: p }) : void run(p))}>{p.kind === 'file' ? 'Connect…' : 'Try demo'}</Button>
            </div>
          </article>
        ))}
      </div>
      <p className="faint small" style={{ marginTop: 14 }}>New systems plug in as providers (see docs/INTEGRATIONS.md) — the preview, field locking, re-sync and disconnect work the same for every one.</p>

      {dialog?.kind === 'guide' && (
        <Modal title={`${dialog.connId ? 'Sync' : 'Connect'} ${dialog.provider.name}`} onClose={close}
          footer={<><span className="spacer" /><Button onClick={close}>Cancel</Button><Button variant="primary" icon="ul" onClick={() => { const { provider, connId } = dialog; close(); void run(provider, connId); }}>Choose file{dialog.provider.multiple ? 's' : ''}…</Button></>}>
          <ol className="steps">{dialog.provider.guide.map(g => <li key={g}>{g}</li>)}</ol>
          <p className="small faint" style={{ marginTop: 10 }}>Accepted: {dialog.provider.accept}</p>
        </Modal>
      )}
      {dialog?.kind === 'loading' && <Modal title={`Reading ${dialog.provider.name}…`} onClose={close}><div className="row" style={{ justifyContent: 'center', padding: 24 }}><Spinner label="Reading school data" /></div></Modal>}
      {dialog?.kind === 'error' && (
        <Modal title={`Couldn’t read ${dialog.provider.name}`} onClose={close} footer={<><span className="spacer" /><Button variant="primary" onClick={close}>OK</Button></>}>
          <p className="muted">Nothing was imported.</p><p style={{ marginTop: 8 }}>{dialog.message}</p>
        </Modal>
      )}
      {dialog?.kind === 'preview' && <Preview provider={dialog.provider} connId={dialog.connId} data={dialog.data} initial={dialog.plan} onClose={close} />}
      {dialog?.kind === 'disconnect' && (() => {
        const c = connections.find(x => x.id === dialog.connId);
        if (!c) return null;
        const go = (removeData: boolean) => {
          update('Disconnect school', w => disconnect(w, c.id, removeData));
          toast(`Disconnected ${c.label}`, { icon: 'school', body: removeData ? 'Imported data removed · Ctrl+Z to undo' : 'Imported data kept as your own · Ctrl+Z to undo' });
          close();
        };
        return (
          <Modal title={`Disconnect ${c.label}?`} onClose={close}
            footer={<><Button onClick={close}>Cancel</Button><span className="spacer" /><Button variant="danger" onClick={() => go(true)}>Remove imported data</Button><Button variant="primary" onClick={() => go(false)}>Keep my data</Button></>}>
            <p className="muted"><b>Keep my data</b> turns everything it imported into your own editable data. <b>Remove imported data</b> deletes the subjects it created, its open tasks, exams, grades and class times (completed tasks are kept).</p>
          </Modal>
        );
      })()}
    </div>
  );
}
