import { relative } from '@/core/dates';
import { parseQuickTask } from '@/core/quickAdd';
import { newTask } from '@/core/tasks';
import { appStore, update } from '@/state/workspace';
import { toast } from '@/ui/toast';

/** Parse a one-line task ("Essay draft fri 5pm !high") and add it. Returns false if there is no title. */
export function addQuickTask(text: string): boolean {
  const ws = appStore.get().ws;
  if (!ws) return false;
  const q = parseQuickTask(text, ws.subjects);
  if (!q.title) return false;
  const t = newTask({ title: q.title, due: q.due, time: q.time, priority: q.priority, tags: q.tags, subject: q.subject });
  update('Add task', w => { w.tasks.unshift(t); });
  toast('Task added', { icon: 'tasks', body: `${q.title}${q.due ? ` · ${relative(q.due).toLowerCase()}` : ''}` });
  return true;
}
