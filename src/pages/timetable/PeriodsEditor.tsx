import { useState } from 'react';
import { hm, mins } from '@/core/dates';
import type { Period } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Button } from '@/ui/kit';
import { Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

/** Edit bell times. Lessons in a period follow its new times. */
export function PeriodsEditor({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [rows, setRows] = useState<Period[]>(() => [...ws.timetable.periods].sort((a, b) => a.n - b.n).map(p => ({ ...p })));
  const used = new Set(ws.timetable.lessons.map(l => l.period));
  const error = rows.some(p => mins(p.end) <= mins(p.start)) ? 'Each period must end after it starts.'
    : new Set(rows.map(p => p.n)).size !== rows.length ? 'Period numbers must be unique.' : '';
  const set = (i: number, patch: Partial<Period>) => setRows(r => r.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const add = () => setRows(r => {
    const last = r[r.length - 1];
    const start = last ? hm(mins(last.end) + 10) : '08:00';
    return [...r, { n: Math.max(0, ...r.map(p => p.n)) + 1, start, end: hm(mins(start) + 45) }];
  });
  const save = () => {
    update('Edit bell times', w => {
      const old = new Map(w.timetable.periods.map(p => [p.n, p]));
      w.timetable.periods = rows;
      for (const l of w.timetable.lessons) {
        const p = rows.find(x => x.n === l.period), o = old.get(l.period);
        // Lessons that used the old bell times move to the new ones; custom-timed lessons stay.
        if (p && o && l.start === o.start && l.end === o.end && !l.src.startsWith('school:')) { l.start = p.start; l.end = p.end; }
      }
    });
    toast('Bell times saved', { icon: 'clock' });
    onClose();
  };
  return (
    <Modal title="Bell times" onClose={onClose}
      footer={<><Button icon="plus" onClick={add}>Add period</Button><span className="spacer" />{error && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}<Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!!error} onClick={save}>Save</Button></>}>
      <p className="muted small" style={{ marginBottom: 10 }}>Periods are the rows of your timetable. Lessons that use a period’s times move with it.</p>
      <div className="items">
        {rows.map((p, i) => (
          <div key={i} className="item-row">
            <span className="mono small" style={{ width: 34 }}>P{p.n}</span>
            <input className="input" type="time" aria-label={`Period ${p.n} start`} value={p.start} onChange={e => set(i, { start: e.target.value })} />
            <span className="faint">–</span>
            <input className="input" type="time" aria-label={`Period ${p.n} end`} value={p.end} onChange={e => set(i, { end: e.target.value })} />
            <Button size="sm" variant="ghost" iconOnly icon="x" title={used.has(p.n) ? 'In use by lessons' : 'Remove period'} disabled={used.has(p.n)} onClick={() => setRows(r => r.filter((_, j) => j !== i))} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
