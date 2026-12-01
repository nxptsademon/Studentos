import { beforeEach, describe, expect, it } from 'vitest';
import type { StorageAdapter } from '../persistence';
import { appStore, boot, flush, undo, update } from '../workspace';

function memoryStorage(initial: string | null = null): StorageAdapter & { data: string | null; saves: number } {
  return {
    kind: 'browser', data: initial, saves: 0,
    async load() { return this.data; },
    async save(json) { this.data = json; this.saves++; },
    async location() { return 'memory'; }
  };
}

describe('workspace controller', () => {
  let mem: ReturnType<typeof memoryStorage>;
  beforeEach(async () => {
    mem = memoryStorage();
    await boot(mem);
    await flush();
  });

  it('creates and saves sample data on first run', () => {
    const s = appStore.get();
    expect(s.status).toBe('ready');
    expect(s.firstRun).toBe(true);
    expect(mem.data).toContain('"schemaVersion"');
  });

  it('records undoable changes and reverts them', async () => {
    const original = appStore.get().ws!.prefs.accent;
    update('Change accent', d => { d.prefs.accent = '#123456'; });
    expect(appStore.get().ws!.prefs.accent).toBe('#123456');
    expect(appStore.get().undo.at(-1)?.label).toBe('Change accent');
    expect(undo()).toBe('Change accent');
    expect(appStore.get().ws!.prefs.accent).toBe(original);
    await flush();
    expect(JSON.parse(mem.data!).prefs.accent).toBe(original);
  });

  it('does not record no-op or unlabeled changes', () => {
    const n = appStore.get().undo.length;
    update('Nothing', d => { d.prefs.accent = String(d.prefs.accent); });
    update(null, d => { d.profile.quickNote = 'hello'; });
    expect(appStore.get().undo.length).toBe(n);
    expect(appStore.get().ws!.profile.quickNote).toBe('hello');
  });

  it('only replaces the sections that changed (structural sharing)', () => {
    const before = appStore.get().ws!;
    update('Rename', d => { d.profile.name = 'Sam'; });
    const after = appStore.get().ws!;
    expect(after.profile).not.toBe(before.profile);
    expect(after.tasks).toBe(before.tasks);
    expect(after.prefs).toBe(before.prefs);
  });

  it('reports a readable error for a corrupt workspace', async () => {
    await boot(memoryStorage('{"not":"a workspace"}'));
    expect(appStore.get().status).toBe('error');
    expect(appStore.get().error).toMatch(/does not look like/);
  });
});
