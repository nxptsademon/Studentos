import { useState } from 'react';
import { neededScore } from '@/core/gradeGoal';
import type { Subject, Workspace } from '@/core/types';
import { navigate } from '@/app/router';
import { Icon } from '@/ui/Icon';
import { Badge, Button, Card } from '@/ui/kit';
import { addFiles, openExternally, sizeLabel, viewFile } from '@/pages/files/fileStore';

/** "What do I need on the final?" */
export function GradeGoal({ s }: { s: Subject }) {
  const done = s.grades.reduce((a, g) => a + (g.ew ? 1 : g.weight), 0);
  const [remaining, setRemaining] = useState(() => String(Math.max(0, Math.round(100 - done))));
  const [target, setTarget] = useState(String(s.target || 90));
  const grades = s.grades.map(g => ({ score: g.score, weight: g.ew ? 1 : g.weight }));
  const r = neededScore(grades, Number(remaining) || 0, Number(target) || 0);
  return (
    <Card title="What do I need?" icon="target">
      <div className="row wrap" style={{ gap: 10 }}>
        <label className="field" style={{ width: 150 }}><span className="field-label">Weight still to come</span><input className="input" type="number" min={0} value={remaining} onChange={e => setRemaining(e.target.value)} /></label>
        <label className="field" style={{ width: 130 }}><span className="field-label">Target %</span><input className="input" type="number" min={0} max={100} value={target} onChange={e => setTarget(e.target.value)} /></label>
      </div>
      <div className="goal-out">
        {r.status === 'no-remaining' ? <span className="muted small">Enter how much of the grade is still to come (e.g. 40 for a final worth 40%).</span>
          : r.status === 'reached' ? <><Badge tone="ok">Target secured</Badge><span className="small">Even 0% on the rest keeps you at {target}%.</span></>
          : r.status === 'impossible' ? <><Badge tone="bad">Out of reach</Badge><span className="small">You’d need {r.needed.toFixed(1)}% — consider a target of {Math.floor((r.current * r.done + 100 * Number(remaining)) / (r.done + Number(remaining)))}% or lower.</span></>
          : <><span className="big-num">{r.needed.toFixed(1)}%</span><span className="small muted">average needed on the remaining {remaining} weight to finish at {target}%.</span></>}
      </div>
      <p className="faint tiny">Current weighted average: {r.done ? `${r.current.toFixed(1)}%` : '—'} from {r.done} weight graded so far.</p>
    </Card>
  );
}

export function SubjectFiles({ ws, s }: { ws: Workspace; s: Subject }) {
  const files = ws.files.filter(f => f.local && f.ref === s.id);
  return (
    <Card title="Files" icon="folder" action={<Button size="sm" icon="plus" onClick={() => void addFiles(s.id)}>Add</Button>}>
      {files.length === 0 ? <p className="muted small">Attach worksheets, slides and readings. Open them with the calculator beside.</p> : (
        <div className="list">
          {files.map(f => (
            <div key={f.id} className="li">
              <Icon name="clip" size="sm" />
              <button type="button" className="plain-btn" style={{ flex: 1, minWidth: 0 }} onClick={() => { viewFile(f.id); navigate('files'); }}><div className="t trunc">{f.name}</div><div className="s">{sizeLabel(f.size)}</div></button>
              <Button size="sm" variant="ghost" iconOnly icon="ext" title="Open in its app" onClick={() => void openExternally(f.id)} />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
