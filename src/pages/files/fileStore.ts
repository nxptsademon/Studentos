/** Attaching, opening and removing files (desktop only — files are copied into StudentOS's folder). */
import { today } from '@/core/dates';
import type { StoredFile } from '@/core/types';
import { attachFile, chooseFiles, isDesktop, openAttachment, removeAttachment } from '@/platform/desktop';
import { createStore, useStore } from '@/state/createStore';
import { appStore, update } from '@/state/workspace';
import { toast } from '@/ui/toast';

const EXT: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', mp4: 'video/mp4', mp3: 'audio/mpeg', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
export const typeOf = (name: string) => EXT[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
export const viewable = (f: StoredFile) => /^(application\/pdf|image\/|text\/|video\/|audio\/)/.test(f.type);
export const sizeLabel = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** Pick files with the Windows dialog, copy them into StudentOS and register them. `ref` = subject id. */
export async function addFiles(ref = ''): Promise<StoredFile[]> {
  if (!isDesktop()) { toast('Files work in the desktop app', { icon: 'info', body: 'Attachments are stored on your PC by the Windows app.' }); return []; }
  const paths = await chooseFiles();
  const added: StoredFile[] = [];
  for (const p of paths) {
    try {
      const f = await attachFile(p);
      added.push({ id: f.id, name: f.name, size: f.size, type: typeOf(f.name), added: today(), local: true, ref });
    } catch (e) { toast('Couldn’t add a file', { icon: 'info', body: String(e) }); }
  }
  if (added.length) {
    update(null, w => { w.files.push(...added); });
    toast(`${added.length} file${added.length > 1 ? 's' : ''} added`, { icon: 'folder' });
  }
  return added;
}

export async function deleteFile(id: string): Promise<void> {
  try { await removeAttachment(id); } catch { /* already gone */ }
  update(null, w => {
    w.files = w.files.filter(f => f.id !== id);
    for (const t of w.tasks) if (t.attachments.includes(id)) t.attachments = t.attachments.filter(a => a !== id);
  });
}

export const openExternally = (id: string) => openAttachment(id).catch(e => toast('Couldn’t open the file', { icon: 'info', body: String(e) }));

/** File shown in the viewer (Files page). */
const viewer = createStore<string | null>(null);
export const viewFile = (id: string | null) => viewer.set(id);
export const useViewedFile = () => useStore(viewer, s => s);
export const fileById = (id: string) => appStore.get().ws?.files.find(f => f.id === id);
