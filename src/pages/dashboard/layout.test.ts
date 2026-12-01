import { describe, expect, it } from 'vitest';
import type { Widget } from '@/core/types';
import { add, move, moveTo, ordered, remove, resize, togglePin } from './layout';

const W = (id: string, w = 4, pin = false): Widget => ({ id, type: 'tasks', w, h: 0, pin });

describe('dashboard layout operations', () => {
  const list = [W('a'), W('b'), W('c', 4, true)];
  it('orders pinned widgets first', () => expect(ordered(list).map(w => w.id)).toEqual(['c', 'a', 'b']));
  it('moves within the same pin group only', () => {
    expect(move(list, 'b', -1).map(w => w.id)).toEqual(['c', 'b', 'a']);
    expect(move(list, 'a', -1).map(w => w.id)).toEqual(['a', 'b', 'c']); // can't jump above a pinned widget
  });
  it('drops onto a target position and adopts its pin state', () => {
    const out = moveTo(list, 'b', 'c');
    expect(out.map(w => w.id)).toEqual(['b', 'c', 'a']);
    expect(out[0]!.pin).toBe(true);
  });
  it('resizes through the allowed widths and clamps', () => {
    expect(resize([W('a', 4)], 'a', 1)[0]!.w).toBe(5);
    expect(resize([W('a', 12)], 'a', 1)[0]!.w).toBe(12);
    expect(resize([W('a', 3)], 'a', -1)[0]!.w).toBe(3);
    expect(resize([W('a', 9)], 'a', 1)[0]!.w).toBe(12);
  });
  it('pins, removes and adds', () => {
    expect(togglePin(list, 'a')[0]!.pin).toBe(true);
    expect(remove(list, 'a').map(w => w.id)).toEqual(['b', 'c']);
    const added = add(list, 'notes', 6);
    expect(added).toHaveLength(4);
    expect(added[3]).toMatchObject({ type: 'notes', w: 6, pin: false });
  });
});
