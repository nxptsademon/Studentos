/** Pure layout operations on a dashboard's widget list (unit-tested, used by the editor). */
import { uid } from '@/core/ids';
import type { Widget, WidgetType } from '@/core/types';

export const WIDTHS = [3, 4, 5, 6, 7, 8, 9, 12] as const;

/** Pinned widgets first, preserving relative order otherwise. */
export const ordered = (ws: readonly Widget[]): Widget[] => [...ws.filter(w => w.pin), ...ws.filter(w => !w.pin)];

export function move(list: readonly Widget[], id: string, delta: number): Widget[] {
  const arr = ordered(list);
  const i = arr.findIndex(w => w.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= arr.length || arr[i]!.pin !== arr[j]!.pin) return [...list];
  [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  return arr;
}

/** Move `id` to the position of `targetId` (drag and drop). */
export function moveTo(list: readonly Widget[], id: string, targetId: string): Widget[] {
  const arr = ordered(list);
  const from = arr.findIndex(w => w.id === id), to = arr.findIndex(w => w.id === targetId);
  if (from < 0 || to < 0 || from === to) return [...list];
  const pin = arr[to]!.pin;
  const [w] = arr.splice(from, 1);
  arr.splice(to, 0, { ...w!, pin });
  return ordered(arr);
}

export function resize(list: readonly Widget[], id: string, dir: 1 | -1): Widget[] {
  return list.map(w => {
    if (w.id !== id) return w;
    const i = WIDTHS.findIndex(x => x >= w.w);
    const next = WIDTHS[Math.max(0, Math.min(WIDTHS.length - 1, (i < 0 ? WIDTHS.length - 1 : i) + dir))]!;
    return { ...w, w: next };
  });
}

export const togglePin = (list: readonly Widget[], id: string): Widget[] => list.map(w => (w.id === id ? { ...w, pin: !w.pin } : w));
export const remove = (list: readonly Widget[], id: string): Widget[] => list.filter(w => w.id !== id);
export const add = (list: readonly Widget[], type: WidgetType, width: number): Widget[] => [...list, { id: `${type}-${uid().slice(0, 5)}`, type, w: width, h: 0, pin: false }];
