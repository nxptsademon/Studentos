import { useState, type FormEvent } from 'react';
import { diffDays, duration, fmt, relative, time12, today } from '@/core/dates';
import { uid } from '@/core/ids';
import { nextOccurrence } from '@/core/reminders';
import type { Reminder, ReminderType } from '@/core/types';
import { notify } from '@/platform/notify';
import { playSound, SOUND_OPTIONS } from '@/platform/sound';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Badge, Button, Card, EmptyState, Segmented, Switch } from '@/ui/kit';
import { Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

const TYPES: { id: ReminderType; label: string; icon: IconName }[] = [
  { id: 'assignment', label: 'Assignment', icon: 'tasks' }, { id: 'exam', label: 'Exam', icon: 'flag' }, { id: 'homework', label: 'Homework', icon: 'pen' },
  { id: 'event', label: 'Event', icon: 'cal' }, { id: 'study', label: 'Study session', icon: 'timer' }
];

function Editor({ r, onClose }: { r: Reminder | null; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [d, setD] = useState<Reminder>(() => r ? { ...r } : { id: uid(), title: '', type: 'assignment', trigger: 'time', date: today(), time: '18:00', repeat: 'none', interval: 2, subject: ws.subjects[0]?.id ?? '', location: '', lead: 0, active: true, fired: '' });
  const set = (p: Partial<Reminder>) => setD(x => ({ ...x, ...p }));
  const valid = d.title.trim() && (d.trigger !== 'time' || (d.date && d.time)) && (d.trigger !== 'subject' || d.subject) && (d.trigger !== 'location' || d.location.trim());
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    update(r ? 'Edit reminder' : 'New reminder', w => {
      const clean = { ...d, title: d.title.trim(), location: d.location.trim(), fired: r && (r.date !== d.date || r.time !== d.time) ? '' : d.fired };
      const i = w.reminders.findIndex(x => x.id === d.id);
      if (i >= 0) w.reminders[i] = clean; else w.reminders.push(clean);
    });
    toast(r ? 'Reminder saved' : 'Reminder added', { icon: 'bell' });
    onClose();
  };
  return (
    <Modal title={r ? 'Edit reminder' : 'New reminder'} onClose={onClose} wide
      footer={<>{r && <Button variant="danger" icon="trash" onClick={() => { update('Delete reminder', w => { w.reminders = w.reminders.filter(x => x.id !== r.id); }); toast('Reminder deleted', { icon: 'trash', body: 'Press Ctrl+Z to undo.' }); onClose(); }}>Delete</Button>}<span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="rem-form" disabled={!valid}>{r ? 'Save' : 'Add reminder'}</Button></>}>
      <form id="rem-form" className="fgrid" onSubmit={save}>
        <Field label="Title" full><input className="input" autoFocus required value={d.title} placeholder="e.g. Submit lab report" onChange={e => set({ title: e.target.value })} /></Field>
        <Field label="Type"><select className="input" value={d.type} onChange={e => set({ type: e.target.value as ReminderType })}>{TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
        <Field label="Remind me">
          <select className="input" value={d.trigger} onChange={e => set({ trigger: e.target.value as Reminder['trigger'] })}>
            <option value="time">At a date and time</option><option value="subject">Before a class</option><option value="location">When I check in at a place</option>
          </select>
        </Field>
        {d.trigger === 'time' && <>
          <Field label="Date"><input className="input" type="date" value={d.date} onChange={e => set({ date: e.target.value })} /></Field>
          <Field label="Time"><input className="input" type="time" value={d.time} onChange={e => set({ time: e.target.value })} /></Field>
          <Field label="Repeat"><select className="input" value={d.repeat} onChange={e => set({ repeat: e.target.value as Reminder['repeat'] })}><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="custom">Every … days</option></select></Field>
          {d.repeat === 'custom' ? <Field label="Every (days)"><input className="input" type="number" min={1} max={365} value={d.interval} onChange={e => set({ interval: Math.max(1, Number(e.target.value) || 1) })} /></Field> : <span />}
        </>}
        {d.trigger === 'subject' && <Field label="Class"><select className="input" value={d.subject} onChange={e => set({ subject: e.target.value })}><option value="">Choose…</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
        {d.trigger !== 'location' && (
          <Field label="How early">
            <select className="input" value={d.lead} onChange={e => set({ lead: Number(e.target.value) })}>
              {[0, 5, 10, 15, 30, 60, 120, 1440].map(m => <option key={m} value={m}>{m ? `${duration(m)} before` : d.trigger === 'subject' ? 'When class starts' : 'At that time'}</option>)}
            </select>
          </Field>
        )}
        <Field label="Sound">
          <div className="row" style={{ gap: 6 }}>
            <select className="input" style={{ flex: 1 }} value={d.sound ?? ''} onChange={e => set({ sound: e.target.value as Reminder['sound'] })}>
              <option value="">Default ({SOUND_OPTIONS.find(o => o.id === ws.prefs.alerts.reminder)?.label})</option>
              {SOUND_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <Button iconOnly icon="play" title="Preview sound" onClick={() => playSound(d.sound || ws.prefs.alerts.reminder, ws.prefs.alerts.volume)} />
          </div>
        </Field>
        <Field label={d.trigger === 'location' ? 'Place' : 'Place (optional)'} full><input className="input" value={d.location} placeholder="e.g. Library" onChange={e => set({ location: e.target.value })} /></Field>
      </form>
    </Modal>
  );
}

export function RemindersPage() {
  const ws = useWorkspace(w => w);
  const [filter, setFilter] = useState<'all' | ReminderType>('all');
  const [edit, setEdit] = useState<Reminder | null | 'new'>(null);
  const d0 = today();
  const when = (r: Reminder) => {
    if (r.trigger === 'subject') return `${r.lead ? `${duration(r.lead)} before` : 'At the start of'} every ${ws.subjects.find(s => s.id === r.subject)?.name ?? 'class'} class`;
    if (r.trigger === 'location') return `When you check in at ${r.location}`;
    const occ = nextOccurrence(r, d0);
    const rep = r.repeat === 'daily' ? ' · every day' : r.repeat === 'weekly' ? ' · every week' : r.repeat === 'custom' ? ` · every ${r.interval} days` : '';
    return `${occ ? `${relative(occ, d0)}, ${fmt(occ)}` : ''} at ${time12(r.time, ws.prefs.clock24)}${r.lead ? ` (${duration(r.lead)} early)` : ''}${rep}`;
  };
  const list = ws.reminders.filter(r => filter === 'all' || r.type === filter)
    .sort((a, b) => Number(b.active) - Number(a.active) || (nextOccurrence(a, d0) ?? 'z').localeCompare(nextOccurrence(b, d0) ?? 'z'));
  const upcoming = ws.reminders.filter(r => r.active && r.trigger === 'time').map(r => ({ r, d: nextOccurrence(r, d0) }))
    .filter((x): x is { r: Reminder; d: string } => !!x.d && x.d >= d0 && diffDays(x.d, d0) <= 7).sort((a, b) => `${a.d}${a.r.time}`.localeCompare(`${b.d}${b.r.time}`));
  const places = [...new Set(ws.reminders.filter(r => r.trigger === 'location' && r.active).map(r => r.location))];
  const checkIn = (place: string) => {
    const hits = ws.reminders.filter(r => r.active && r.trigger === 'location' && r.location === place);
    hits.forEach(r => { void notify(r.title, `You’re at ${place}`); toast(r.title, { icon: 'mappin', body: `You’re at ${place}` }); });
    if (hits[0]) playSound(hits[0].sound || ws.prefs.alerts.reminder, ws.prefs.alerts.volume);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Reminders</h1><p>{ws.reminders.filter(r => r.active).length} active · Windows notifications while StudentOS is running.</p></div>
        <div className="row"><Button icon="bell" onClick={() => { playSound(ws.prefs.alerts.reminder, ws.prefs.alerts.volume); void notify('Reminder test', 'This is how StudentOS reminders look and sound.'); }}>Test notification</Button><Button variant="primary" icon="plus" onClick={() => setEdit('new')}>New reminder</Button></div>
      </div>
      <div className="subj-grid-detail">
        <div className="col-stack">
          <Segmented label="Filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, ...TYPES.map(t => ({ value: t.id, label: t.label }))]} />
          {list.length === 0 ? <EmptyState icon="bell" title="No reminders">Get notified before classes, deadlines and exams.</EmptyState> : (
            <div className="card" style={{ padding: '4px 16px' }}>
              <div className="list">
                {list.map(r => {
                  const t = TYPES.find(x => x.id === r.type) ?? TYPES[3]!;
                  return (
                    <div key={r.id} className="li" style={{ opacity: r.active ? 1 : 0.5 }}>
                      <span className="conn-ic sm"><Icon name={r.trigger === 'location' ? 'mappin' : r.trigger === 'subject' ? 'book' : t.icon} size="sm" /></span>
                      <button type="button" className="plain-btn" style={{ flex: 1, minWidth: 0 }} onClick={() => setEdit(r)}>
                        <div className="t trunc">{r.title}</div><div className="s trunc">{when(r)}</div>
                      </button>
                      <Badge>{t.label}</Badge>
                      <Switch label={`${r.title} active`} checked={r.active} onChange={v => update(v ? 'Turn reminder on' : 'Turn reminder off', w => { const x = w.reminders.find(y => y.id === r.id); if (x) x.active = v; })} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="col-stack">
          <Card title="Next 7 days" icon="clock">
            {upcoming.length === 0 ? <p className="muted small">Nothing scheduled.</p> : <div className="list">{upcoming.map(x => <div key={x.r.id} className="li"><div style={{ flex: 1, minWidth: 0 }}><div className="t trunc">{x.r.title}</div><div className="s">{relative(x.d, d0)} · {time12(x.r.time, ws.prefs.clock24)}</div></div></div>)}</div>}
          </Card>
          <Card title="Check in" icon="mappin">
            {places.length === 0 ? <p className="muted small">Add a reminder for a place (like “Library”) to check in here.</p> : <div className="col-gap">{places.map(p => <Button key={p} icon="mappin" onClick={() => checkIn(p)}>I’m at {p}</Button>)}</div>}
          </Card>
          <Card title="Notify me about" icon="gear">
            <div className="list">{TYPES.map(t => (
              <div key={t.id} className="li"><span style={{ flex: 1 }} className="small">{t.label}s</span>
                <Switch label={`Notify about ${t.label}`} checked={ws.prefs.notify[t.id] !== false} onChange={v => update('Change notifications', w => { w.prefs.notify[t.id] = v; })} /></div>
            ))}</div>
          </Card>
        </div>
      </div>
      {edit && <Editor r={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
