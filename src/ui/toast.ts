/** Global toast queue. Call `toast()` from anywhere; `<Toaster/>` renders it. */
import { createStore, useStore } from '@/state/createStore';
import type { IconName } from './icons';

export interface ToastAction { label: string; run: () => void }
export interface Toast { id: number; title: string; body?: string; icon?: IconName; action?: ToastAction; ttl: number }

const store = createStore<Toast[]>([]);
let seq = 0;

export function toast(title: string, opts: { body?: string; icon?: IconName; action?: ToastAction; ttl?: number } = {}): number {
  const t: Toast = { id: ++seq, title, ttl: opts.ttl ?? 3800, ...opts };
  store.set(list => [...list.slice(-3), t]);
  if (t.ttl > 0) setTimeout(() => dismiss(t.id), t.ttl);
  return t.id;
}
export const dismiss = (id: number) => store.set(list => list.filter(t => t.id !== id));
export const useToasts = () => useStore(store, s => s);
