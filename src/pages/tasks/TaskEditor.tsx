import { useMemo, useState, type FormEvent } from 'react';
import { relative, time12 } from '@/core/dates';
import { uid } from '@/core/ids';
import { SUBJECT_COLORS } from '@/core/prefs';
import { CATEGORIES, lessonById, lessonLabel, linkableLessons, lockedFields, newTask, relinkForDate, setStatus, STATUSES, taskProgress } from '@/core/tasks';
import type { ChecklistItem, Difficulty, Priority, Repeat, Task, TaskStatus } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';
import { Confirm, Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';
import { closeTaskEditor, useTaskEditor } from './editorStore';
import { timer } from '@/pages/focus/engine';
import { addFiles, viewFile } from '@/pages/files/fileStore';
import { navigate } from '@/app/router';

type ItemKind = 'checklist' | 'subtasks';

function ItemList({ kind, items, onChange }: { kind: ItemKind; items: ChecklistItem[]; onChange: (items: ChecklistItem[]) => void }) {
  const label = kind === 'checklist' ? 'Checklist' : 'Subtasks';
  const set = (id: string, patch: Partial<ChecklistItem>) => onChange(items.map(c => (c.id === id ? { ...c, ...patch } : c)));
  return (
    <div className="field full">
      <div className="row"><span className="field-label">{label}</span><span className="spacer" />
        <Button size="sm" variant="ghost" icon="plus" onClick={() => onChange([...items, { id: uid(), text: '', done: false }])}>{kind === 'checklist' ? 'Add item' : 'Add subtask'}</Button>
      </div>
      {items.length > 0 && (
        <div className="items">
          {items.map(c => (
            <div key={c.id} className={`item-row${c.done ? ' done' : ''}`}>
              <button type="button" className="check" role="checkbox" aria-checked={c.done} aria-label={`Mark “${c.text || 'item'}” ${c.done ? 'not done' : 'done'}`} onClick={() => set(c.id, { done: !c.done })}>
                <svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
              </button>
              <input className="input" value={c.text} aria-label={`${label} item`} placeholder="Describe the step" autoFocus={!c.text}
                onChange={e => set(c.id, { text: e.target.value })} />
              {kind === 'subtasks' && <input type="date" className="input" style={{ flex: 'none', width: 140 }} value={c.due ?? ''} aria-label="Subtask due date" onChange={e => set(c.id, { due: e.target.value })} />}
              <Button size="sm" variant="ghost" iconOnly icon="x" title="Remove" onClick={() => onChange(items.filter(x => x.id !== c.id))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor({ id, defaults }: { id: string | null; defaults: Partial<Task> }) {
  const ws = useWorkspace(w => w);
  const existing = id ? ws.tasks.find(t => t.id === id) : undefined;
  const isNew = !existing;
  const [d, setD] = useState<Task>(() => (existing ? structuredClone({ ...existing, subtasks: existing.subtasks ?? [] }) : newTask(defaults)));
  const [tags, setTags] = useState(d.tags.join(', '));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const locked = useMemo(() => lockedFields(ws, d), [ws, d]);
  const conn = d.ext ? ws.integrations.connections.find(c => c.id === d.ext!.conn) : undefined;
  const set = (patch: Partial<Task>) => setD(x => ({ ...x, ...patch }));
  const clock24 = ws.prefs.clock24;

  const lessons = linkableLessons(ws, d.due);
  const current = lessonById(ws, d.lesson?.id);
  const hasItems = d.checklist.length + (d.subtasks?.length ?? 0) > 0;

  const onDue = (due: string) => {
    const keep = d.lesson ? relinkForDate(ws, d.lesson.id, due) : '';
    set({ due, lesson: keep ? { id: keep, date: due } : undefined });
  };
  const onLesson = (lessonId: string) => {
    const l = lessonById(ws, lessonId);
    if (!l) { set({ lesson: undefined }); return; }
    set({ lesson: { id: l.id, date: d.due }, subject: l.subject, time: d.time || (locked.has('time') ? d.time : l.start) });
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const title = d.title.trim();
    if (!title) return;
    const clean: Task = {
      ...d, title,
      tags: tags.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean),
      checklist: d.checklist.filter(c => c.text.trim()),
      subtasks: (d.subtasks ?? []).filter(c => c.text.trim()),
      estimate: Math.max(0, Math.round(d.estimate || 0))
    };
    if (!clean.lesson || !lessonById(ws, clean.lesson.id)) delete clean.lesson;
    clean.progress = clean.checklist.length + (clean.subtasks?.length ?? 0) ? taskProgress(clean) : clean.progress;
    const targetStatus = clean.status;
    update(isNew ? 'Create task' : 'Edit task', w => {
      const i = w.tasks.findIndex(t => t.id === clean.id);
      const prevStatus = i >= 0 ? w.tasks[i]!.status : 'todo';
      const stored = { ...clean, status: prevStatus, completed: i >= 0 ? w.tasks[i]!.completed : '' };
      if (i >= 0) w.tasks[i] = stored; else w.tasks.unshift(stored);
      if (targetStatus !== prevStatus) setStatus(w.tasks, clean.id, targetStatus);
    });
    if (isNew) toast('Task created', { icon: 'tasks', body: `${title}${clean.due ? ` · due ${relative(clean.due).toLowerCase()}` : ''}` });
    closeTaskEditor();
  };

  const remove = () => {
    update('Delete task', w => {
      w.tasks = w.tasks.filter(t => t.id !== d.id);
      if (d.ext) {
        const c = w.integrations.connections.find(x => x.id === d.ext!.conn);
        if (c) c.dismissed = [...(c.dismissed ?? []), d.ext.key];
      }
    });
    toast('Task deleted', { icon: 'trash', body: 'Press Ctrl+Z to undo.' });
    closeTaskEditor();
  };
  const archive = () => {
    update(d.archived ? 'Restore task' : 'Archive task', w => { const t = w.tasks.find(x => x.id === d.id); if (t) t.archived = !t.archived; });
    toast(d.archived ? 'Task restored' : 'Task archived', { icon: 'archive', body: d.title });
    closeTaskEditor();
  };

  if (confirmDelete) {
    return (
      <Confirm title="Delete task?" confirmLabel="Delete" onCancel={() => setConfirmDelete(false)} onConfirm={remove}>
        “{d.title}” will be removed{conn ? ' and won’t be imported again by school sync' : ''}. You can undo this with Ctrl+Z.
      </Confirm>
    );
  }

  const footer = (
    <>
      {!isNew && <>
        <Button variant="danger" icon="trash" onClick={() => setConfirmDelete(true)}>Delete</Button>
        <Button icon="archive" onClick={archive}>{d.archived ? 'Unarchive' : 'Archive'}</Button>
        <Button icon="timer" onClick={() => { timer.focusOn(d.subject, d.id); closeTaskEditor(); navigate('focus'); }}>Focus on this</Button>
      </>}
      <span className="spacer" />
      <Button onClick={closeTaskEditor}>Cancel</Button>
      <Button variant="primary" type="submit" form="task-form" disabled={!d.title.trim()}>{isNew ? 'Create task' : 'Save'}</Button>
    </>
  );

  return (
    <Modal title={isNew ? 'New task' : 'Edit task'} onClose={closeTaskEditor} footer={footer} wide>
      <form id="task-form" className="fgrid" onSubmit={save}>
        {conn && (
          <p className="notice full"><Icon name="school" size="sm" />
            <span>From {conn.label}. {[...locked].join(', ')} update with each sync; everything else here is yours.{d.url && <> <a href={d.url} target="_blank" rel="noreferrer">Open in school system ↗</a></>}</span>
          </p>
        )}
        <Field label="Title" full>
          <input className="input" required autoFocus value={d.title} readOnly={locked.has('title')} placeholder="e.g. Problem set 10" onChange={e => set({ title: e.target.value })} />
        </Field>
        <Field label="Description" full>
          <textarea className="input" value={d.description} placeholder="Details, instructions, links…" onChange={e => set({ description: e.target.value })} />
        </Field>
        <Field label="Due date"><input className="input" type="date" value={d.due} readOnly={locked.has('due')} onChange={e => onDue(e.target.value)} /></Field>
        <Field label="Due time"><input className="input" type="time" value={d.time} readOnly={locked.has('time')} onChange={e => set({ time: e.target.value })} /></Field>
        <Field label="Subject">
          <select className="input" value={d.subject} onChange={e => set({ subject: e.target.value, lesson: lessonById(ws, d.lesson?.id)?.subject === e.target.value ? d.lesson : undefined })}>
            <option value="">No subject</option>
            {ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select className="input" value={d.category} onChange={e => set({ category: e.target.value })}>
            {[...new Set([...CATEGORIES, d.category])].map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={<><Icon name="table" size="sm" />Class on the due date</>} full
          hint={current ? `Linked to ${lessonLabel(ws, current, clock24)}. Shows in the timetable and the subject.` : 'Link this task to a lesson so it appears on that class in your timetable.'}>
          <select className="input" aria-label="Linked lesson" value={d.lesson?.id ?? ''} onChange={e => onLesson(e.target.value)} disabled={!d.due}>
            <option value="">{!d.due ? 'Pick a due date first' : lessons.length ? 'Not linked to a class' : 'No classes on this day'}</option>
            {lessons.map(l => <option key={l.id} value={l.id}>{`P${l.period} · ${ws.subjects.find(s => s.id === l.subject)?.name ?? 'Class'} · ${time12(l.start, clock24)}–${time12(l.end, clock24)}`}</option>)}
            {current && !lessons.some(l => l.id === current.id) && <option value={current.id}>{lessonLabel(ws, current, clock24)} (other day)</option>}
          </select>
        </Field>
        <Field label="Priority">
          <select className="input" value={d.priority} onChange={e => set({ priority: e.target.value as Priority })}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
          </select>
        </Field>
        <Field label="Difficulty">
          <select className="input" value={d.difficulty} onChange={e => set({ difficulty: e.target.value as Difficulty })}>
            <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </select>
        </Field>
        <Field label="Estimated time (minutes)"><input className="input" type="number" min={0} step={5} value={d.estimate} onChange={e => set({ estimate: Number(e.target.value) })} /></Field>
        <Field label="Repeat">
          <select className="input" value={d.repeat} onChange={e => set({ repeat: e.target.value as Repeat })}>
            <option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </select>
        </Field>
        <Field label="Status">
          <select className="input" value={d.status} onChange={e => set({ status: e.target.value as TaskStatus })}>
            {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Tags" hint="Comma separated, e.g. graded, quiz"><input className="input" value={tags} onChange={e => setTags(e.target.value)} /></Field>
        <Field label={`Progress · ${hasItems ? taskProgress(d) : d.progress}%`} hint={hasItems ? 'Calculated from the checklist and subtasks.' : undefined}>
          <input type="range" min={0} max={100} step={5} value={hasItems ? taskProgress(d) : d.progress} disabled={hasItems} onChange={e => set({ progress: Number(e.target.value) })} />
        </Field>
        <Field label="Colour label">
          <div className="colors" role="group" aria-label="Colour label">
            <button type="button" className="none" aria-pressed={!d.color} aria-label="Subject colour" title="Use subject colour" onClick={() => set({ color: '' })} />
            {SUBJECT_COLORS.slice(0, 8).map(c => <button key={c} type="button" style={{ ['--c' as string]: c }} aria-pressed={d.color === c} aria-label={c} onClick={() => set({ color: c })} />)}
          </div>
        </Field>
        <ItemList kind="checklist" items={d.checklist} onChange={checklist => set({ checklist })} />
        <ItemList kind="subtasks" items={d.subtasks ?? []} onChange={subtasks => set({ subtasks })} />
        <div className="field full">
          <div className="row"><span className="field-label">Files</span><span className="spacer" />
            <Button size="sm" variant="ghost" icon="clip" onClick={() => void addFiles(d.subject).then(fs => { if (fs.length) set({ attachments: [...d.attachments, ...fs.map(f => f.id)] }); })}>Attach file</Button>
          </div>
          {d.attachments.length > 0 && (
            <div className="chips">
              {d.attachments.map(id => { const f = ws.files.find(x => x.id === id); return f ? (
                <span key={id} className="tag file-chip">
                  <button type="button" className="plain-btn" onClick={() => { viewFile(id); closeTaskEditor(); navigate('files'); }} title="Open with calculator beside it"><Icon name="clip" size="sm" />{f.name}</button>
                  <button type="button" className="plain-btn" aria-label={`Remove ${f.name}`} onClick={() => set({ attachments: d.attachments.filter(a => a !== id) })}><Icon name="x" size="sm" /></button>
                </span>
              ) : null; })}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}

/** Mounted once in the app shell; renders the editor when `openTaskEditor()` is called. */
export function TaskEditorHost() {
  const state = useTaskEditor();
  if (!state) return null;
  return <Editor key={state.id ?? 'new'} id={state.id} defaults={state.defaults} />;
}
