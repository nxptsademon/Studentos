import { useMemo, useState } from 'react';
import { relative, time12 } from '@/core/dates';
import { parseQuickTask } from '@/core/quickAdd';
import { newTask } from '@/core/tasks';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { toast } from '@/ui/toast';

/** One-line task entry: "Essay draft fri 5pm !high #history". */
export function QuickAdd({ compact }: { compact?: boolean }) {
  const ws = useWorkspace(w => w);
  const [text, setText] = useState('');
  const q = useMemo(() => parseQuickTask(text, ws.subjects), [text, ws.subjects]);
  const add = () => {
    if (!q.title) return;
    const t = newTask({ title: q.title, due: q.due, time: q.time, priority: q.priority, tags: q.tags, subject: q.subject });
    update('Add task', w => { w.tasks.unshift(t); });
    toast('Task added', { icon: 'tasks', body: `${q.title}${q.due ? ` · ${relative(q.due).toLowerCase()}` : ''}` });
    setText('');
  };
  const subj = ws.subjects.find(s => s.id === q.subject);
  return (
    <>
      <label className="quickadd">
        <Icon name="plus" size="sm" />
        <input value={text} placeholder={compact ? 'Add a task…' : 'Add a task — try “Essay draft fri 5pm !high #history”'} aria-label="Quick add task"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setText(''); }} />
        {!compact && <span className="hint">Enter to add</span>}
      </label>
      {text.trim() && (q.due || q.time || q.subject || q.priority !== 'medium' || q.tags.length > 0) && (
        <div className="qa-preview">
          {q.due && <span className="tag"><Icon name="cal" size="sm" />{relative(q.due)}</span>}
          {q.time && <span className="tag"><Icon name="clock" size="sm" />{time12(q.time, ws.prefs.clock24)}</span>}
          {subj && <span className="tag"><i className="dot" style={{ ['--c' as string]: subj.color }} />{subj.name}</span>}
          {q.priority !== 'medium' && <span className={`prio ${q.priority}`}>{q.priority}</span>}
          {q.tags.map(t => <span key={t} className="tag">#{t}</span>)}
        </div>
      )}
    </>
  );
}
