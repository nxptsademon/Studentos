import { useState } from 'react';
import { uid } from '@/core/ids';
import type { Goal } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Button } from '@/ui/kit';
import { Modal } from '@/ui/Modal';

type Metric = 'focus' | 'tasks' | 'cards' | 'manual';
const METRICS: { id: Metric; label: string; unit: string }[] = [
  { id: 'focus', label: 'Focus hours (automatic)', unit: 'h' }, { id: 'tasks', label: 'Tasks completed (automatic)', unit: 'tasks' },
  { id: 'cards', label: 'Flashcards reviewed (automatic)', unit: 'cards' }, { id: 'manual', label: 'I update it myself', unit: '' }
];

export function GoalsEditor({ onClose }: { onClose: () => void }) {
  const goals = useWorkspace(w => w.goals);
  const [list, setList] = useState<Goal[]>(() => goals.map(g => ({ ...g })));
  const set = (i: number, p: Partial<Goal>) => setList(l => l.map((g, j) => (j === i ? { ...g, ...p } : g)));
  const save = () => { update('Edit goals', w => { w.goals = list.filter(g => g.title.trim() && g.target > 0); }); onClose(); };
  return (
    <Modal title="Weekly goals" onClose={onClose} wide footer={<><Button icon="plus" onClick={() => setList(l => [...l, { id: uid(), title: 'Focus 10 hours', scope: 'week', target: 10, current: 0, unit: 'h', auto: 'focus' }])}>Add goal</Button><span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      {list.length === 0 && <p className="muted small">No goals yet. Add one to track it on the dashboard.</p>}
      <div className="items">
        {list.map((g, i) => (
          <div key={g.id} className="item-row">
            <input className="input" value={g.title} aria-label="Goal name" onChange={e => set(i, { title: e.target.value })} />
            <select className="input" style={{ flex: 'none', width: 230 }} value={g.auto ?? 'manual'} aria-label="Measures" onChange={e => { const m = METRICS.find(x => x.id === e.target.value)!; set(i, m.id === 'manual' ? { auto: undefined, unit: g.unit } : { auto: m.id, unit: m.unit }); }}>
              {METRICS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            {!g.auto && <input className="input" style={{ flex: 'none', width: 70 }} type="number" min={0} value={g.current} aria-label="Progress so far" title="Progress so far" onChange={e => set(i, { current: Number(e.target.value) })} />}
            <span className="faint small">of</span>
            <input className="input" style={{ flex: 'none', width: 70 }} type="number" min={1} value={g.target} aria-label="Target" onChange={e => set(i, { target: Number(e.target.value) })} />
            <select className="input" style={{ flex: 'none', width: 110 }} value={g.scope} aria-label="Period" onChange={e => set(i, { scope: e.target.value as Goal['scope'] })}><option value="week">this week</option><option value="month">this month</option><option value="semester">this term</option></select>
            <Button size="sm" variant="ghost" iconOnly icon="x" title="Remove goal" onClick={() => setList(l => l.filter((_, j) => j !== i))} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
