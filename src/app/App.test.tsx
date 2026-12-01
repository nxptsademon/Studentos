import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { appStore, boot, flush } from '@/state/workspace';
import { App } from './App';

describe('App', () => {
  it('boots into the dashboard and supports undo with Ctrl+Z', async () => {
    localStorage.clear();
    await act(async () => { await boot(); await flush(); });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(document.querySelector('[data-widget=tasks]')).toBeTruthy();

    const before = appStore.get().ws!.tasks.filter(t => t.status === 'done').length;
    const first = screen.getAllByRole('checkbox')[0]!;
    await act(async () => { fireEvent.click(first); });
    expect(appStore.get().ws!.tasks.filter(t => t.status === 'done').length).toBe(before + 1);

    await act(async () => { fireEvent.keyDown(window, { key: 'z', ctrlKey: true }); });
    expect(appStore.get().ws!.tasks.filter(t => t.status === 'done').length).toBe(before);
    expect(await screen.findByText('Undone: Complete task')).toBeTruthy();
  });

  it('opens settings and applies the theme', async () => {
    await act(async () => { await boot(); });
    render(<App />);
    await act(async () => { fireEvent.keyDown(window, { key: ',', ctrlKey: true }); });
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Dark/ })); });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
