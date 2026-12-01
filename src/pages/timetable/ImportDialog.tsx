import { useMemo, useState } from 'react';
import { applyImport, planImport, type ImportedLesson, type PlanItem } from '@/core/timetableImport';
import { DAY_NAMES } from '@/core/timetable';
import { update, useWorkspace } from '@/state/workspace';
import { downloadTemplate } from './io';
import { Icon } from '@/ui/Icon';
import { Badge, Button } from '@/ui/kit';
import { Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

export function ImportErrors({ file, errors, warnings, onClose }: { file: string; errors: string[]; warnings: string[]; onClose: () => void }) {
  return (
    <Modal title={`Can’t import ${file}`} onClose={onClose} wide
      footer={<><Button icon="dl" onClick={downloadTemplate}>Download template</Button><span className="spacer" /><Button variant="primary" onClick={onClose}>OK</Button></>}>
      <p className="muted" style={{ marginBottom: 12 }}>Nothing was imported. Fix {errors.length === 1 ? 'this problem' : `these ${errors.length} problems`} in the file and try again — or start from the template.</p>
      <ul className="errlist">
        {errors.slice(0, 25).map(e => <li key={e}>{e}</li>)}
        {errors.length > 25 && <li>…and {errors.length - 25} more.</li>}
      </ul>
      {warnings.length > 0 && <p className="small muted" style={{ marginTop: 12 }}>{warnings.join(' ')}</p>}
    </Modal>
  );
}

function StatusBadge({ p, replace, name }: { p: PlanItem; replace: boolean; name: (id: string) => string }) {
  if (p.status === 'new') return <Badge tone="ok">New</Badge>;
  if (p.status === 'duplicate') return <Badge>Already there · skip</Badge>;
  if (p.status === 'school') return <Badge tone="bad">School lesson · skip</Badge>;
  return replace ? <Badge tone="accent">Replaces {name(p.with!.subject)}</Badge> : <Badge tone="bad">Clashes with {name(p.with!.subject)} · skip</Badge>;
}

export function ImportPreview({ file, lessons, warnings, onClose }: { file: string; lessons: ImportedLesson[]; warnings: string[]; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [replaceAll, setReplaceAll] = useState(false);
  const [replaceConflicts, setReplaceConflicts] = useState(false);
  const plan = useMemo(() => planImport(ws, lessons, replaceAll), [ws, lessons, replaceAll]);
  const count = (k: PlanItem['status']) => plan.filter(p => p.status === k).length;
  const newSubjects = [...new Set(plan.filter(p => !p.subjectId && p.status !== 'school').map(p => p.subject))];
  const importing = count('new') + (replaceConflicts ? count('conflict') : 0);
  const name = (id: string) => ws.subjects.find(s => s.id === id)?.name ?? 'another class';
  const byDay = ([1, 2, 3, 4, 5, 6, 0] as const).map(d => [d, plan.filter(p => p.day === d).sort((a, b) => a.period - b.period)] as const).filter(([, ps]) => ps.length);

  const go = () => {
    let res = { added: 0, createdSubjects: [] as string[], relinked: 0, unlinked: 0 };
    update('Import timetable', w => { res = applyImport(w, plan, { replaceAll, replaceConflicts }); });
    toast(`Imported ${res.added} lesson${res.added === 1 ? '' : 's'}`, {
      icon: 'table', ttl: 6000,
      body: [res.createdSubjects.length && `${res.createdSubjects.length} new subject(s)`, res.relinked && `${res.relinked} task(s) re-attached`, res.unlinked && `${res.unlinked} task(s) unlinked`, 'Ctrl+Z to undo'].filter(Boolean).join(' · ')
    });
    onClose();
  };

  return (
    <Modal title="Preview timetable import" onClose={onClose} wide
      footer={<><span className="faint small spacer">Nothing changes until you import · Ctrl+Z undoes the import</span><Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon="check" disabled={importing === 0} onClick={go}>Import {importing} lesson{importing === 1 ? '' : 's'}</Button></>}>
      <div className="row wrap" style={{ marginBottom: 12, gap: 6 }}>
        <Badge><Icon name="table" size="sm" />{file}</Badge>
        <Badge tone="ok">{count('new')} new</Badge>
        {count('duplicate') > 0 && <Badge>{count('duplicate')} already there</Badge>}
        {count('conflict') > 0 && <Badge tone="bad">{count('conflict')} clash{count('conflict') > 1 ? 'es' : ''}</Badge>}
        {count('school') > 0 && <Badge tone="bad">{count('school')} on school-synced slots</Badge>}
      </div>
      {newSubjects.length > 0 && <p className="small" style={{ marginBottom: 10 }}><Icon name="book" size="sm" /> New subjects will be created: <b>{newSubjects.join(', ')}</b></p>}
      {warnings.length > 0 && <p className="small muted" style={{ marginBottom: 10 }}>{warnings.join(' ')}</p>}
      <div className="row wrap" style={{ gap: 16, marginBottom: 12 }}>
        <label className="row small"><input type="checkbox" checked={replaceAll} onChange={e => setReplaceAll(e.target.checked)} /> Replace my whole manual timetable</label>
        {count('conflict') > 0 && <label className="row small"><input type="checkbox" checked={replaceConflicts} onChange={e => setReplaceConflicts(e.target.checked)} /> Replace lessons that clash</label>}
      </div>
      <div className="table-wrap">
        <table className="ttprev">
          <thead><tr><th>Day</th><th>Lesson</th><th>Time</th><th>Subject</th><th>Room</th><th>Teacher</th><th>Week</th><th /></tr></thead>
          <tbody>
            {byDay.map(([d, ps]) => ps.map((p, i) => (
              <tr key={`${p.row}`}>
                <td>{i === 0 && <b>{DAY_NAMES[d]}</b>}</td>
                <td className="mono">P{p.period}</td>
                <td className="mono nowrap">{p.start}–{p.end}</td>
                <td>{p.subject}{!p.subjectId && <> <span className="tag">new</span></>}</td>
                <td>{p.room}</td><td>{p.teacher}</td>
                <td>{p.weekType === 'all' ? 'All' : p.weekType}</td>
                <td><StatusBadge p={p} replace={replaceConflicts} name={name} /></td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      {replaceAll && <p className="small muted" style={{ marginTop: 10 }}>Your manual lessons will be replaced. Tasks linked to a removed lesson move to the new lesson in the same slot when there is one, otherwise they’re kept unlinked. School lessons are never touched.</p>}
    </Modal>
  );
}
