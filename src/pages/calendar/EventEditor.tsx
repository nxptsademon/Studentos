import { useState, type FormEvent } from 'react';
import { hm, mins } from '@/core/dates';
import { uid } from '@/core/ids';
import type { CalendarEvent, EventType, StudyBlock } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';
import { Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

export type EditTarget = { kind: 'event'; id: string | null } | { kind: 'block'; id: string | null };
type Kind = EventType | 'block';

interface Draft { kind: Kind; title: string; date: string; start: string; end: string; subject: string; location: string; task: string; done: boolean }

export function EventEditor({ target, defaults, onClose }: { target: EditTarget; defaults: { date: string; start?: string }; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const ev = target.kind === 'event' && target.id ? ws.events.find(e => e.id === target.id) : undefined;
  const bl = target.kind === 'block' && target.id ? ws.blocks.find(b => b.id === target.id) : undefined;
  const isNew = !ev && !bl;
  const school = !!ev?.ext && ws.integrations.connections.some(c => c.id === ev.ext!.conn);
  const [d, setD] = useState<Draft>(() => {
    if (ev) return { kind: ev.type, title: ev.title, date: ev.date, start: ev.start, end: ev.end, subject: ev.subject, location: ev.location, task: '', done: false };
    if (bl) return { kind: 'block', title: bl.title, date: bl.date, start: bl.start, end: bl.end, subject: bl.subject, location: '', task: bl.task ?? '', done: bl.done };
    const s = defaults.start ?? '16:00';
    return { kind: target.kind === 'block' ? 'block' : 'event', title: '', date: defaults.date, start: s, end: hm(mins(s) + 60), subject: '', location: '', task: '', done: false };
  });
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }));
  const timeError = d.start && d.end && mins(d.end) <= mins(d.start) ? 'Ends before it starts.' : d.kind === 'block' && (!d.start || !d.end) ? 'A study block needs a start and end time.' : '';
  const valid = d.title.trim() && d.date && !timeError;

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    update(isNew ? 'Add to calendar' : 'Edit calendar item', w => {
      // A kind change (event ↔ block) moves the item between lists.
      w.events = w.events.filter(x => x.id !== ev?.id || d.kind !== 'block');
      w.blocks = w.blocks.filter(x => x.id !== bl?.id || d.kind === 'block');
      if (d.kind === 'block') {
        const b: StudyBlock = { id: bl?.id ?? uid(), title: d.title.trim(), date: d.date, start: d.start, end: d.end, subject: d.subject, done: d.done, ...(d.task ? { task: d.task } : {}), ...(bl?.auto ? { auto: true } : {}) };
        const i = w.blocks.findIndex(x => x.id === b.id);
        if (i >= 0) w.blocks[i] = b; else w.blocks.push(b);
      } else {
        const base: CalendarEvent = ev ? { ...ev } : { id: uid(), title: '', type: 'event', date: '', start: '', end: '', subject: '', location: '' };
        const next: CalendarEvent = school ? { ...base, type: d.kind, subject: d.subject } : { ...base, title: d.title.trim(), type: d.kind, date: d.date, start: d.start, end: d.start ? d.end : '', subject: d.subject, location: d.location };
        const i = w.events.findIndex(x => x.id === next.id);
        if (i >= 0) w.events[i] = next; else w.events.push(next);
      }
    });
    toast(isNew ? 'Added to calendar' : 'Saved', { icon: 'cal' });
    onClose();
  };
  const remove = () => {
    update('Delete calendar item', w => {
      if (ev) {
        w.events = w.events.filter(x => x.id !== ev.id);
        const c = ev.ext && w.integrations.connections.find(x => x.id === ev.ext!.conn);
        if (c && ev.ext) c.dismissed = [...(c.dismissed ?? []), ev.ext.key];
      }
      if (bl) w.blocks = w.blocks.filter(x => x.id !== bl.id);
    });
    toast('Deleted', { icon: 'trash', body: 'Press Ctrl+Z to undo.' });
    onClose();
  };

  return (
    <Modal title={isNew ? 'Add to calendar' : d.kind === 'block' ? 'Study block' : 'Event'} onClose={onClose} wide
      footer={<>{!isNew && <Button variant="danger" icon="trash" onClick={remove}>Delete</Button>}<span className="spacer" />{timeError && <span className="small" style={{ color: 'var(--bad)' }}>{timeError}</span>}<Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="event-form" disabled={!valid}>{isNew ? 'Add' : 'Save'}</Button></>}>
      <form id="event-form" className="fgrid" onSubmit={save}>
        {school && <p className="notice full"><Icon name="school" size="sm" /><span>Synced from your school — title, date, time and place update on each sync.</span></p>}
        <Field label="Type">
          <select className="input" value={d.kind} disabled={school} onChange={e => set({ kind: e.target.value as Kind })}>
            <option value="block">Study block</option><option value="exam">Exam</option><option value="event">Event</option><option value="deadline">Deadline</option>
          </select>
        </Field>
        <Field label="Title"><input className="input" autoFocus required value={d.title} readOnly={school} placeholder={d.kind === 'block' ? 'e.g. Revise chapter 5' : 'e.g. Chemistry midterm'} onChange={e => set({ title: e.target.value })} /></Field>
        <Field label="Date"><input className="input" type="date" required value={d.date} readOnly={school} onChange={e => set({ date: e.target.value })} /></Field>
        <Field label="Subject"><select className="input" value={d.subject} onChange={e => set({ subject: e.target.value })}><option value="">No subject</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Starts" hint={d.kind !== 'block' ? 'Leave empty for an all-day item.' : undefined}><input className="input" type="time" value={d.start} readOnly={school} onChange={e => set({ start: e.target.value })} /></Field>
        <Field label="Ends"><input className="input" type="time" value={d.end} readOnly={school} disabled={!d.start} onChange={e => set({ end: e.target.value })} /></Field>
        {d.kind === 'block' ? (
          <>
            <Field label="For task"><select className="input" value={d.task} onChange={e => { const t = ws.tasks.find(x => x.id === e.target.value); set({ task: e.target.value, ...(t && !d.title ? { title: t.title } : {}), ...(t?.subject ? { subject: t.subject } : {}) }); }}>
              <option value="">No task</option>{ws.tasks.filter(t => !t.archived && t.status !== 'done').map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select></Field>
            <Field label="Status"><label className="row small"><input type="checkbox" checked={d.done} onChange={e => set({ done: e.target.checked })} /> Done</label></Field>
          </>
        ) : <Field label="Location" full><input className="input" value={d.location} readOnly={school} placeholder="e.g. Gym A" onChange={e => set({ location: e.target.value })} /></Field>}
      </form>
    </Modal>
  );
}
