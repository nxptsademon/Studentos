/** Task mutations shared by the task list, board, calendar, dashboard and timetable. */
import { relative } from '@/core/dates';
import { relinkForDate, setStatus } from '@/core/tasks';
import type { Task, TaskStatus } from '@/core/types';
import { update } from '@/state/workspace';
import { toast } from '@/ui/toast';

export function changeStatus(t: Task, status: TaskStatus) {
  if (t.status === status) return;
  let next: Task | null = null;
  update(status === 'done' ? 'Complete task' : 'Change task status', w => { next = setStatus(w.tasks, t.id, status); });
  if (status === 'done') {
    const n = next as Task | null;
    toast('Task complete · +25 XP', { icon: 'check', body: n ? `Next one scheduled for ${relative(n.due).toLowerCase()}.` : t.title });
  }
}

export function reschedule(id: string, due: string) {
  update('Reschedule task', w => {
    const t = w.tasks.find(x => x.id === id);
    if (!t || t.due === due) return;
    t.due = due;
    // Keep the class link if that class (or another of the same subject) happens on the new day.
    if (t.lesson) {
      const keep = relinkForDate(w, t.lesson.id, due);
      if (keep) t.lesson = { id: keep, date: due }; else delete t.lesson;
    }
  });
}

