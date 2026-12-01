import { describe, expect, it } from 'vitest';
import { defaultNav } from '@/core/prefs';
import { movePage, orderedPages, visiblePages } from './navOrder';

describe('sidebar order', () => {
  it('defaults to registry order and appends unknown pages', () => {
    const nav = { ...defaultNav(), order: ['subjects'] };
    const ids = orderedPages(nav).map(p => p.id);
    expect(ids[0]).toBe('subjects');
    expect(ids).toContain('dashboard');
  });
  it('moves pages and never hides settings', () => {
    const nav = defaultNav();
    const order = movePage(nav, 'calendar', -1);
    expect(order.indexOf('calendar')).toBe(0);
    expect(order.indexOf('dashboard')).toBe(1);
    const hidden = visiblePages({ ...nav, hidden: ['tasks', 'settings'] }).map(p => p.id);
    expect(hidden).not.toContain('tasks');
    expect(hidden).toContain('settings');
  });
});
