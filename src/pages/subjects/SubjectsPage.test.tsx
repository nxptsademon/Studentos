import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { navigate } from '@/app/router';
import { appStore, boot } from '@/state/workspace';

describe('Subjects page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await act(async () => { await boot(); });
    render(<App />);
    act(() => navigate('subjects'));
  });

  it('opens a subject workspace with its tasks and classes', async () => {
    fireEvent.click(screen.getByRole('heading', { name: 'Calculus II' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Calculus II' })).toBeTruthy();
    const ws = appStore.get().ws!;
    const open = ws.tasks.filter(t => t.subject === 's1' && !t.archived && t.status !== 'done');
    expect(screen.getByText(open[0]!.title)).toBeTruthy();
    expect(screen.getAllByText(/^P\d+$/).length).toBe(ws.timetable.lessons.filter(l => l.subject === 's1').length);
  });

  it('adds a grade and undoes it', async () => {
    act(() => navigate('subjects', 's2'));
    const before = appStore.get().ws!.subjects.find(s => s.id === 's2')!.grades.length;
    fireEvent.change(screen.getByLabelText('Grade item'), { target: { value: 'Quiz 5' } });
    fireEvent.change(screen.getByLabelText('Score'), { target: { value: '91' } });
    await act(async () => { fireEvent.click(within(screen.getByLabelText('Grade item').closest('form')!).getByRole('button', { name: 'Add' })); });
    expect(appStore.get().ws!.subjects.find(s => s.id === 's2')!.grades.length).toBe(before + 1);
    await act(async () => { fireEvent.keyDown(window, { key: 'z', ctrlKey: true }); });
    expect(appStore.get().ws!.subjects.find(s => s.id === 's2')!.grades.length).toBe(before);
  });

  it('rejects unsafe resource links', () => {
    act(() => navigate('subjects', 's3'));
    fireEvent.change(screen.getByLabelText('Resource title'), { target: { value: 'Bad' } });
    fireEvent.change(screen.getByLabelText('Resource link'), { target: { value: 'javascript:alert(1)' } });
    expect(screen.getByText('Links must start with https://')).toBeTruthy();
  });
});
