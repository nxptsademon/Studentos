import { useState } from 'react';
import { addDays, fmt, today } from '@/core/dates';
import { planRevision } from '@/core/calendar';
import { update, useWorkspace } from '@/state/workspace';
import { Button } from '@/ui/kit';
import { Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

/** Spread revision sessions for an exam across the days before it. */
export function RevisionPlanner({ onClose, onDone }: { onClose: () => void; onDone: (firstDate: string) => void }) {
  const ws = useWorkspace(w => w);
  const d0 = today();
  const exams = ws.events.filter(e => e.type === 'exam' && e.date > d0).sort((a, b) => a.date.localeCompare(b.date));
  const [examId, setExamId] = useState(exams[0]?.id ?? 'custom');
  const [title, setTitle] = useState(''), [date, setDate] = useState(addDays(d0, 7)), [subject, setSubject] = useState('');
  const [topics, setTopics] = useState(''), [minutes, setMinutes] = useState(45), [from, setFrom] = useState(d0);
  const exam = exams.find(e => e.id === examId);
  const T = exam ? exam.title : title.trim(), D = exam ? exam.date : date, S = exam ? exam.subject : subject;
  const topicList = topics.split('\n').map(t => t.trim()).filter(Boolean);
  const valid = !!T && D > d0 && from < D;
  const go = () => {
    let added: { date: string }[] = [];
    update('Plan revision', w => { added = planRevision(w, { exam: examId, title: T, subject: S, date: D, topics: topicList, minutes, from }); });
    if (!added.length) { toast('No free time found', { icon: 'info', body: 'Try shorter sessions or an earlier start date.' }); return; }
    toast(`Planned ${added.length} revision session${added.length > 1 ? 's' : ''}`, { icon: 'wand', body: `Before ${T} on ${fmt(D)} · drag to adjust · Ctrl+Z to undo` });
    onDone(added[0]!.date);
  };
  return (
    <Modal title="Plan exam revision" onClose={onClose} wide footer={<><span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="accent" icon="wand" disabled={!valid} onClick={go}>Plan revision</Button></>}>
      <div className="fgrid">
        <Field label="Exam" full>
          <select className="input" value={examId} onChange={e => setExamId(e.target.value)}>
            {exams.map(e => <option key={e.id} value={e.id}>{e.title} · {fmt(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}</option>)}
            <option value="custom">Another exam…</option>
          </select>
        </Field>
        {!exam && <>
          <Field label="Exam name"><input className="input" autoFocus value={title} placeholder="e.g. Biology unit test" onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="Exam date"><input className="input" type="date" value={date} min={addDays(d0, 1)} onChange={e => setDate(e.target.value)} /></Field>
          <Field label="Subject"><select className="input" value={subject} onChange={e => setSubject(e.target.value)}><option value="">No subject</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <span />
        </>}
        <Field label="Topics to cover" hint="One per line. Each gets its own session (twice if there’s time), plus a full review the day before." full>
          <textarea className="input" value={topics} placeholder={'Cell structure\nPhotosynthesis\nGenetics'} onChange={e => setTopics(e.target.value)} />
        </Field>
        <Field label="Session length"><select className="input" value={minutes} onChange={e => setMinutes(Number(e.target.value))}>{[30, 45, 60, 90].map(m => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
        <Field label="Start from"><input className="input" type="date" value={from} min={d0} max={addDays(D, -1)} onChange={e => setFrom(e.target.value)} /></Field>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>Sessions are placed in your free time — after classes on weekdays, daytime at weekends — and never on top of other plans.</p>
    </Modal>
  );
}
