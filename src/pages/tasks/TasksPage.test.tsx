import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { navigate } from '@/app/router';
import { appStore, boot } from '@/state/workspace';

describe('Tasks page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await act(async () => { await boot(); });
    render(<App />);
    act(() => navigate('tasks'));
  });

  it('creates a task linked to a class and undoes it', async () => {
    const ws = appStore.get().ws!;
    const before = ws.tasks.length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'New task' })); });
    const dialog = screen.getByRole('dialog', { name: 'New task' });
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Revise chapter 4' } });
    const lessonSelect = within(dialog).getByLabelText('Linked lesson') as HTMLSelectElement;
    const firstLesson = [...lessonSelect.options].find(o => o.value);
    if (firstLesson) fireEvent.change(lessonSelect, { target: { value: firstLesson.value } });
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Create task' })); });

    const created = appStore.get().ws!.tasks.find(t => t.title === 'Revise chapter 4')!;
    expect(created).toBeTruthy();
    expect(appStore.get().ws!.tasks.length).toBe(before + 1);
    if (firstLesson) {
      const l = appStore.get().ws!.timetable.lessons.find(x => x.id === firstLesson.value)!;
      expect(created.lesson?.id).toBe(l.id);
      expect(created.subject).toBe(l.subject); // subject follows the class
    }
    expect(screen.getByText('Revise chapter 4')).toBeTruthy();

    await act(async () => { fireEvent.keyDown(window, { key: 'z', ctrlKey: true }); });
    expect(appStore.get().ws!.tasks.length).toBe(before);
  });

  it('filters by search text and shows an empty state', async () => {
    fireEvent.change(screen.getByLabelText('Search tasks'), { target: { value: 'zzzz-no-match' } });
    expect(await screen.findByText('No tasks match')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText('No tasks match')).toBeNull();
  });

  it('switches to the board view', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByRole('region', { name: 'In progress' })).toBeTruthy();
  });
});
