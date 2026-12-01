import { useState, type FormEvent } from 'react';
import { mins, relative, time12 } from '@/core/dates';
import { lessonLabel, tasksForLesson } from '@/core/tasks';
import { carryTasks, DAY_NAMES, isSchoolLesson, periodFor, rebuildSchedules, removeLesson, type OrphanAction } from '@/core/timetable';
import { uid } from '@/core/ids';
import type { Lesson, WeekType, Weekday } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';
import { Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';
import { openTaskEditor } from '@/pages/tasks/editorStore';

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export interface LessonEditorProps { lessonId: string | null; defaults?: { day?: Weekday; period?: number }; refDate: string; onClose: () => void }

function DeleteLesson({ lesson, onDone, onCancel }: { lesson: Lesson; onDone: () => void; onCancel: () => void }) {
  const ws = useWorkspace(w => w);
  const linked = tasksForLesson(ws.tasks, lesson.id);
  const others = ws.timetable.lessons.filter(l => l.id !== lesson.id && l.subject === lesson.subject);
  const [kind, setKind] = useState<OrphanAction['kind']>('keep');
  const [to, setTo] = useState(others[0]?.id ?? '');
  const go = () => {
    const action: OrphanAction = kind === 'move' ? { kind: 'move', to } : { kind };
    let res = { unlinked: 0, moved: 0, deleted: 0 };
    update('Delete lesson', w => { res = removeLesson(w, lesson.id, action); });
    toast('Lesson deleted', { icon: 'trash', body: [res.moved && `${res.moved} task(s) moved`, res.unlinked && `${res.unlinked} task(s) unlinked`, res.deleted && `${res.deleted} task(s) deleted`, 'Ctrl+Z to undo'].filter(Boolean).join(' · ') });
    onDone();
  };
  const name = ws.subjects.find(s => s.id === lesson.subject)?.name ?? 'this class';
  return (
    <Modal title={linked.length ? 'This lesson has linked tasks' : 'Delete lesson?'} onClose={onCancel}
      footer={<><span className="spacer" /><Button onClick={onCancel}>Cancel</Button><Button variant="danger" icon="trash" onClick={go} disabled={kind === 'move' && !to}>Delete lesson</Button></>}>
      {linked.length === 0 ? <p className="muted">{name} · {DAY_NAMES[lesson.day]} P{lesson.period} will be removed from your timetable.</p> : (
        <div className="col-gap">
          <p className="muted">{linked.length} task{linked.length > 1 ? 's are' : ' is'} attached to {name} · {DAY_NAMES[lesson.day]} P{lesson.period}: {linked.slice(0, 3).map(t => `“${t.title}”`).join(', ')}{linked.length > 3 ? '…' : ''}. What should happen to {linked.length > 1 ? 'them' : 'it'}?</p>
          <label className="opt-row"><input type="radio" name="orphans" checked={kind === 'keep'} onChange={() => setKind('keep')} /><span><b>Keep the tasks</b><br /><span className="small muted">They stay in your task list and subject, just not attached to a class.</span></span></label>
          <label className="opt-row"><input type="radio" name="orphans" checked={kind === 'move'} disabled={!others.length} onChange={() => setKind('move')} /><span><b>Move them to another lesson</b>
            {others.length ? <select className="input" style={{ marginTop: 6 }} value={to} aria-label="Move to lesson" onChange={e => { setTo(e.target.value); setKind('move'); }}>{others.map(o => <option key={o.id} value={o.id}>{lessonLabel(ws, o, ws.prefs.clock24)}</option>)}</select> : <><br /><span className="small muted">No other lessons of this subject.</span></>}
          </span></label>
          <label className="opt-row"><input type="radio" name="orphans" checked={kind === 'delete'} onChange={() => setKind('delete')} /><span><b>Delete the tasks too</b><br /><span className="small muted">Tasks imported from school are kept and only unlinked.</span></span></label>
        </div>
      )}
    </Modal>
  );
}

export function LessonEditor({ lessonId, defaults = {}, refDate, onClose }: LessonEditorProps) {
  const ws = useWorkspace(w => w);
  const existing = lessonId ? ws.timetable.lessons.find(l => l.id === lessonId) : undefined;
  const periods = [...ws.timetable.periods].sort((a, b) => a.n - b.n);
  const [d, setD] = useState<Lesson>(() => {
    if (existing) return { ...existing };
    const p = periods.find(x => x.n === defaults.period) ?? periods[0];
    return { id: `l${uid()}`, day: defaults.day ?? 1, period: p?.n ?? 1, start: p?.start ?? '09:00', end: p?.end ?? '09:45', subject: ws.subjects[0]?.id ?? '', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' };
  });
  const [deleting, setDeleting] = useState(false);
  const live = new Set(ws.integrations.connections.map(c => c.id));
  const school = existing ? isSchoolLesson(existing, live) : false;
  const conn = school ? ws.integrations.connections.find(c => `school:${c.id}` === existing!.src) : undefined;
  const set = (patch: Partial<Lesson>) => setD(x => ({ ...x, ...patch }));
  const linked = existing ? tasksForLesson(ws.tasks, existing.id) : [];
  const invalid = !d.subject ? 'Choose a subject.' : mins(d.end) <= mins(d.start) ? 'The lesson must end after it starts.' : '';
  const subject = ws.subjects.find(s => s.id === d.subject);

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    let carried = 0;
    update(existing ? 'Edit lesson' : 'Add lesson', w => {
      const T = w.timetable;
      const lesson: Lesson = { ...d, period: d.period || periodFor(T, d.start, d.end) };
      const i = T.lessons.findIndex(l => l.id === lesson.id);
      if (i >= 0) {
        const old = T.lessons[i]!;
        T.lessons[i] = school ? { ...old, notes: lesson.notes } : lesson;
        if (!school) carried = carryTasks(w, lesson, old);
      } else T.lessons.push(lesson);
      rebuildSchedules(w);
    });
    toast(existing ? 'Lesson updated' : 'Lesson added', { icon: 'table', body: carried ? `${carried} linked task(s) moved with it.` : `${subject?.name ?? ''} · ${DAY_NAMES[d.day]} P${d.period}` });
    onClose();
  };

  if (deleting && existing) return <DeleteLesson lesson={existing} onCancel={() => setDeleting(false)} onDone={onClose} />;

  return (
    <Modal title={existing ? 'Edit lesson' : 'Add lesson'} onClose={onClose} wide
      footer={<>
        {existing && !school && <Button variant="danger" icon="trash" onClick={() => setDeleting(true)}>Delete</Button>}
        {existing && <Button icon="plus" onClick={() => { onClose(); openTaskEditor(null, { subject: d.subject, due: refDate, time: d.start, lesson: { id: d.id, date: refDate } }); }}>Add task to this class</Button>}
        <span className="spacer" />
        {invalid && <span className="small" style={{ color: 'var(--bad)' }}>{invalid}</span>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit" form="lesson-form" disabled={!!invalid}>{existing ? 'Save' : 'Add lesson'}</Button>
      </>}>
      <form id="lesson-form" className="fgrid" onSubmit={save}>
        {school && <p className="notice full"><Icon name="school" size="sm" /><span>Synced from {conn?.label ?? 'your school'}. Day, time, subject, room and teacher come from the school; you can add notes.</span></p>}
        {ws.subjects.length === 0 && <p className="notice full"><Icon name="info" size="sm" /><span>Add a subject first, or import a timetable — subjects are created automatically from the file.</span></p>}
        <Field label="Subject">
          <select className="input" value={d.subject} disabled={school} onChange={e => set({ subject: e.target.value })}>
            {!d.subject && <option value="">Choose…</option>}
            {ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Day">
          <select className="input" value={d.day} disabled={school} onChange={e => set({ day: Number(e.target.value) as Weekday })}>
            {WEEKDAYS.map(x => <option key={x} value={x}>{DAY_NAMES[x]}</option>)}
          </select>
        </Field>
        <Field label="Period" hint="Picking a period fills in its bell times.">
          <select className="input" value={d.period} disabled={school} onChange={e => { const n = Number(e.target.value); const p = periods.find(x => x.n === n); set(p ? { period: n, start: p.start, end: p.end } : { period: n }); }}>
            {periods.map(p => <option key={p.n} value={p.n}>{`P${p.n} · ${time12(p.start, ws.prefs.clock24)}–${time12(p.end, ws.prefs.clock24)}`}</option>)}
            {!periods.some(p => p.n === d.period) && <option value={d.period}>P{d.period}</option>}
          </select>
        </Field>
        <Field label="Week">
          <select className="input" value={d.weekType} disabled={school} onChange={e => set({ weekType: e.target.value as WeekType })}>
            <option value="all">Every week</option><option value="A">Week A only</option><option value="B">Week B only</option>
          </select>
        </Field>
        <Field label="Starts"><input className="input" type="time" required value={d.start} readOnly={school} onChange={e => set({ start: e.target.value })} /></Field>
        <Field label="Ends"><input className="input" type="time" required value={d.end} readOnly={school} onChange={e => set({ end: e.target.value })} /></Field>
        <Field label="Room" hint={subject?.room ? `Empty uses the subject’s room (${subject.room}).` : undefined}><input className="input" value={d.room} readOnly={school} maxLength={60} onChange={e => set({ room: e.target.value })} /></Field>
        <Field label="Teacher" hint={subject?.teacher ? `Empty uses ${subject.teacher}.` : undefined}><input className="input" value={d.teacher} readOnly={school} maxLength={80} onChange={e => set({ teacher: e.target.value })} /></Field>
        <Field label="Notes" full><textarea className="input" value={d.notes} maxLength={200} placeholder="e.g. Bring a calculator" onChange={e => set({ notes: e.target.value })} /></Field>
        {linked.length > 0 && (
          <div className="field full">
            <span className="field-label">Linked tasks</span>
            <div className="list">
              {linked.map(t => (
                <button key={t.id} type="button" className="li clickable" style={{ textAlign: 'left', background: 'none', border: 0, width: '100%' }} onClick={() => { onClose(); openTaskEditor(t.id); }}>
                  <Icon name="tasks" size="sm" /><span className="t trunc" style={{ flex: 1 }}>{t.title}</span><span className="due">{relative(t.lesson!.date)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
