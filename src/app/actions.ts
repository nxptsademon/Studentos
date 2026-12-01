/** App-level commands shared by buttons and keyboard shortcuts. */
import { undo } from '@/state/workspace';
import { toast } from '@/ui/toast';

export function performUndo(): void {
  const label = undo();
  if (label) toast(`Undone: ${label}`, { icon: 'undo' });
  else toast('Nothing to undo', { icon: 'info', ttl: 2000 });
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  return el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'color'].includes(el.type);
}
