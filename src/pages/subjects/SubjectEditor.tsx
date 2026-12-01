import { useState, type FormEvent } from 'react';
import { SUBJECT_COLORS } from '@/core/prefs';
import { deleteSubject, isSynced, newSubject, syncSource } from '@/core/subjects';
import type { Subject, SubjectField } from '@/core/types';
import { navigate } from '@/app/router';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';
import { Confirm, Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

export function SubjectEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const existing = id ? ws.subjects.find(s => s.id === id) : undefined;
  const [d, setD] = useState<Subject>(() => (existing ? structuredClone(existing) : newSubject(ws)));
  const [confirm, setConfirm] = useState(false);
  const lock = (f: SubjectField) => !!existing && isSynced(ws, existing, f);
  const src = existing ? syncSource(ws, existing) : undefined;
  const set = (patch: Partial<Subject>) => setD(x => ({ ...x, ...patch }));
  const dupe = ws.subjects.some(s => s.id !== d.id && s.name.trim().toLowerCase() === d.name.trim().toLowerCase());

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim() || dupe) return;
    const clean: Subject = { ...d, name: d.name.trim(), code: d.code.trim(), credits: Math.max(0, Number(d.credits) || 0), target: Math.min(100, Math.max(0, Number(d.target) || 0)) };
    update(existing ? 'Edit subject' : 'Add subject', w => {
      const i = w.subjects.findIndex(s => s.id === clean.id);
      if (i >= 0) w.subjects[i] = { ...w.subjects[i]!, ...clean, schedule: w.subjects[i]!.schedule, grades: w.subjects[i]!.grades, resources: w.subjects[i]!.resources, attendance: w.subjects[i]!.attendance };
      else w.subjects.push(clean);
    });
    toast(existing ? 'Subject saved' : 'Subject added', { icon: 'book', body: existing ? undefined : 'Add its classes in the Timetable.' });
    onClose();
    if (!existing) navigate('subjects', clean.id);
  };
  const remove = () => {
    let res = { lessons: 0, tasks: 0 };
    update('Delete subject', w => { res = deleteSubject(w, d.id); });
    toast(`${d.name} deleted`, { icon: 'trash', body: `${res.lessons} lesson(s) removed · tasks kept · Ctrl+Z to undo` });
    onClose();
    navigate('subjects');
  };

  if (confirm) {
    return (
      <Confirm title={`Delete ${d.name}?`} confirmLabel="Delete subject" onCancel={() => setConfirm(false)} onConfirm={remove}>
        Its classes are removed from your timetable. Tasks, notes and flashcards stay but lose their subject.{src ? ` It will come back on the next sync from ${src} unless you skip it there.` : ''}
      </Confirm>
    );
  }
  const L = ({ text, f }: { text: string; f: SubjectField }) => <>{text}{lock(f) && <span className="lockic" title={`From ${src}`}><Icon name="school" size="sm" /></span>}</>;

  return (
    <Modal title={existing ? 'Edit subject' : 'Add subject'} onClose={onClose} wide
      footer={<>
        {existing && <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>Delete</Button>}
        <span className="spacer" />
        {dupe && <span className="small" style={{ color: 'var(--bad)' }}>A subject with this name already exists.</span>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit" form="subject-form" disabled={!d.name.trim() || dupe}>{existing ? 'Save' : 'Add subject'}</Button>
      </>}>
      <form id="subject-form" className="fgrid" onSubmit={save}>
        {src && <p className="notice full"><Icon name="school" size="sm" /><span>Fields marked with the school icon come from {src} and stay in sync. Everything else is yours to fill in.</span></p>}
        <Field label={<L text="Name" f="name" />}><input className="input" required autoFocus value={d.name} readOnly={lock('name')} placeholder="e.g. Physics I" onChange={e => set({ name: e.target.value })} /></Field>
        <Field label={<L text="Course code" f="code" />}><input className="input" value={d.code} readOnly={lock('code')} placeholder="e.g. PHYS 101" onChange={e => set({ code: e.target.value })} /></Field>
        <Field label={<L text="Teacher" f="teacher" />}><input className="input" value={d.teacher} readOnly={lock('teacher')} onChange={e => set({ teacher: e.target.value })} /></Field>
        <Field label={<L text="Teacher email" f="email" />}><input className="input" type="email" value={d.email} readOnly={lock('email')} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label={<L text="Room" f="room" />}><input className="input" value={d.room} readOnly={lock('room')} onChange={e => set({ room: e.target.value })} /></Field>
        <Field label={<L text="Credits" f="credits" />}><input className="input" type="number" min={0} step={0.5} value={d.credits} readOnly={lock('credits')} onChange={e => set({ credits: Number(e.target.value) })} /></Field>
        <Field label="Target grade (%)"><input className="input" type="number" min={0} max={100} value={d.target} onChange={e => set({ target: Number(e.target.value) })} /></Field>
        <Field label="Colour">
          <div className="colors" role="group" aria-label="Subject colour">
            {SUBJECT_COLORS.map(c => <button key={c} type="button" style={{ ['--c' as string]: c }} aria-pressed={d.color === c} aria-label={c} onClick={() => set({ color: c })} />)}
          </div>
        </Field>
        <Field label={<L text="Description" f="description" />} full><textarea className="input" value={d.description} readOnly={lock('description')} onChange={e => set({ description: e.target.value })} /></Field>
        <p className="small muted full"><Icon name="table" size="sm" /> Class times live in the Timetable, so they show everywhere — add or edit them there.</p>
      </form>
    </Modal>
  );
}
