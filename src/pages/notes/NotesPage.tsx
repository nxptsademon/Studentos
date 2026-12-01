import { useMemo, useRef, useState, type MouseEvent } from 'react';
import { ago } from '@/core/dates';
import { uid } from '@/core/ids';
import { excerpt, renderMarkdown, toggleCheck } from '@/core/markdown';
import type { Note } from '@/core/types';
import { pickFile } from '@/platform/files';
import { useStore } from '@/state/createStore';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Button, EmptyState, Segmented } from '@/ui/kit';
import { Confirm, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

import { setView, view, type Mode } from './viewState';

const editNote = (id: string, label: string | null, fn: (n: Note) => void) =>
  update(label, w => { const n = w.notes.find(x => x.id === id); if (n) { fn(n); n.updated = Date.now(); } });

const SNIPPETS: { icon: IconName; label: string; before: string; after?: string; block?: boolean }[] = [
  { icon: 'heading', label: 'Heading', before: '## ', block: true },
  { icon: 'bold', label: 'Bold', before: '**', after: '**' },
  { icon: 'italic', label: 'Italic', before: '*', after: '*' },
  { icon: 'list', label: 'Bulleted list', before: '- ', block: true },
  { icon: 'checklist', label: 'Checklist', before: '- [ ] ', block: true },
  { icon: 'table', label: 'Table', before: '| Column | Column |\n|---|---|\n| | |\n', block: true },
  { icon: 'code', label: 'Code block', before: '```\n', after: '\n```', block: true },
  { icon: 'sigma', label: 'Equation (LaTeX)', before: '$', after: '$' }
];

function Editor({ note }: { note: Note }) {
  const ws = useWorkspace(w => w);
  const { mode } = useStore(view, s => s);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [tags, setTags] = useState(note.tags.join(', '));
  const html = useMemo(() => renderMarkdown(note.body, { interactive: true }), [note.body]);

  const setBody = (body: string) => editNote(note.id, null, n => { n.body = body; });
  const insert = (sn: (typeof SNIPPETS)[number]) => {
    const el = ta.current;
    if (!el) { setBody(note.body + (note.body.endsWith('\n') || !note.body ? '' : '\n') + sn.before + (sn.after ?? '')); return; }
    const { selectionStart: a, selectionEnd: b, value } = el;
    const pre = sn.block && a > 0 && value[a - 1] !== '\n' ? '\n' : '';
    const next = value.slice(0, a) + pre + sn.before + value.slice(a, b) + (sn.after ?? '') + value.slice(b);
    setBody(next);
    requestAnimationFrame(() => { el.focus(); const c = a + pre.length + sn.before.length + (b - a); el.setSelectionRange(c, c); });
  };
  const insertImage = async () => {
    const f = await pickFile('image/*');
    if (!f) return;
    if (f.size > 2_000_000) { toast('Image too large', { icon: 'img', body: 'Use an image under 2 MB.' }); return; }
    const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
    setBody(`${note.body}${note.body && !note.body.endsWith('\n') ? '\n' : ''}![${f.name.replace(/[[\]]/g, '')}](${url})\n`);
  };
  const onPreviewClick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.md-chk');
    if (b?.dataset.line) editNote(note.id, 'Toggle checklist item', n => { n.body = toggleCheck(n.body, Number(b.dataset.line)); });
  };

  if (confirm) return <Confirm title="Delete note?" confirmLabel="Delete" onCancel={() => setConfirm(false)} onConfirm={() => { update('Delete note', w => { w.notes = w.notes.filter(n => n.id !== note.id); }); setView({ id: null }); toast('Note deleted', { icon: 'trash', body: 'Press Ctrl+Z to undo.' }); }}>“{note.title || 'Untitled'}” will be deleted. You can undo this with Ctrl+Z.</Confirm>;

  return (
    <div className="n-ed">
      <div className="n-tools" role="toolbar" aria-label="Formatting">
        {SNIPPETS.map(s => <Button key={s.label} size="sm" variant="ghost" iconOnly icon={s.icon} title={s.label} onClick={() => insert(s)} disabled={mode === 'preview'} />)}
        <Button size="sm" variant="ghost" iconOnly icon="img" title="Insert image" onClick={() => void insertImage()} />
        <span className="spacer" />
        <Segmented<Mode> label="Editor layout" value={mode} onChange={m => setView({ mode: m })} options={[{ value: 'write', label: 'Write' }, { value: 'split', label: 'Split' }, { value: 'preview', label: 'Preview' }]} />
      </div>
      <input className="n-title" value={note.title} placeholder="Untitled" aria-label="Note title" onChange={e => { const v = e.target.value; editNote(note.id, null, n => { n.title = v; }); }} />
      <div className="n-meta">
        <select className="input sm" aria-label="Folder" value={note.folder} onChange={e => { const v = e.target.value; editNote(note.id, 'Move note', n => { n.folder = v; }); }}>
          <option value="">No folder</option>{ws.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select className="input sm" aria-label="Subject" value={note.subject} onChange={e => { const v = e.target.value; editNote(note.id, 'Change note subject', n => { n.subject = v; }); }}>
          <option value="">No subject</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input className="input sm" style={{ width: 200 }} value={tags} placeholder="tags, comma separated" aria-label="Tags" onChange={e => setTags(e.target.value)}
          onBlur={() => editNote(note.id, 'Edit note tags', n => { n.tags = tags.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean); })} />
        <span className="spacer" />
        <Button size="sm" variant="ghost" icon="pin" className={note.pinned ? 'on' : ''} aria-pressed={note.pinned} onClick={() => editNote(note.id, note.pinned ? 'Unpin note' : 'Pin note', n => { n.pinned = !n.pinned; })}>{note.pinned ? 'Pinned' : 'Pin'}</Button>
        <Button size="sm" variant="ghost" icon="star" className={note.fav ? 'on' : ''} aria-pressed={note.fav} onClick={() => editNote(note.id, 'Toggle favourite', n => { n.fav = !n.fav; })}>Favourite</Button>
        <Button size="sm" variant="ghost" iconOnly icon="copy" title="Copy as Markdown" onClick={() => { void navigator.clipboard.writeText(note.body).then(() => toast('Copied as Markdown', { icon: 'copy' }), () => toast('Copy was blocked', { icon: 'copy' })); }} />
        <Button size="sm" variant="ghost" iconOnly icon="trash" title="Delete note" onClick={() => setConfirm(true)} />
      </div>
      <div className={`n-panes${mode === 'split' ? ' split' : ''}`}>
        {mode !== 'preview' && <textarea ref={ta} className="n-src" value={note.body} spellCheck aria-label="Note content (Markdown)" placeholder="Start writing… Markdown, $LaTeX$, tables and - [ ] checklists work." onChange={e => setBody(e.target.value)} />}
        {mode !== 'write' && (note.body.trim()
          ? <div className="md selectable" onClick={onPreviewClick} dangerouslySetInnerHTML={{ __html: html }} />
          : <div className="md faint">Nothing to preview yet.</div>)}
      </div>
    </div>
  );
}

export function NotesPage() {
  const ws = useWorkspace(w => w);
  const { filter, q, id } = useStore(view, s => s);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return ws.notes.filter(n => {
      if (filter === 'pinned' && !n.pinned) return false;
      if (filter === 'fav' && !n.fav) return false;
      if (filter.startsWith('f:') && n.folder !== filter.slice(2)) return false;
      if (filter.startsWith('s:') && n.subject !== filter.slice(2)) return false;
      if (filter.startsWith('t:') && !n.tags.includes(filter.slice(2))) return false;
      return !ql || `${n.title} ${n.body} ${n.tags.join(' ')}`.toLowerCase().includes(ql);
    }).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  }, [ws.notes, filter, q]);
  const current = ws.notes.find(n => n.id === id) ?? list[0];
  const tags = [...new Set(ws.notes.flatMap(n => n.tags))].sort();
  const count = (fn: (n: Note) => boolean) => ws.notes.filter(fn).length;

  const create = () => {
    const n: Note = { id: uid(), title: '', body: '', folder: filter.startsWith('f:') ? filter.slice(2) : '', subject: filter.startsWith('s:') ? filter.slice(2) : '', tags: filter.startsWith('t:') ? [filter.slice(2)] : [], pinned: false, fav: false, updated: Date.now(), attachments: [] };
    update('New note', w => { w.notes.unshift(n); });
    setView({ id: n.id, q: '' });
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.n-title')?.focus());
  };
  const Link = ({ k, label, icon, n, color }: { k: string; label: string; icon?: IconName; n: number; color?: string }) => (
    <button type="button" className="n-link" aria-current={filter === k ? 'true' : undefined} onClick={() => setView({ filter: k, id: null })}>
      {color ? <i className="dot" style={{ ['--c' as string]: color }} /> : <Icon name={icon ?? 'note'} size="sm" />}<span className="trunc">{label}</span><span className="c">{n}</span>
    </button>
  );

  return (
    <div className="page wide">
      <div className="page-head">
        <div><h1>Notes</h1><p>{ws.notes.length} notes · Markdown, LaTeX ($x^2$), tables, checklists and code.</p></div>
        <Button variant="primary" icon="plus" onClick={create}>New note</Button>
      </div>
      <div className="notes">
        <nav className="n-side" aria-label="Note folders">
          <Link k="all" label="All notes" icon="note" n={ws.notes.length} />
          <Link k="pinned" label="Pinned" icon="pin" n={count(n => n.pinned)} />
          <Link k="fav" label="Favourites" icon="star" n={count(n => n.fav)} />
          <div className="nav-label row">Folders<span className="spacer" /><Button size="sm" variant="ghost" iconOnly icon="plus" title="New folder" onClick={() => setNewFolder('')} /></div>
          {ws.folders.map(f => <Link key={f.id} k={`f:${f.id}`} label={f.name} icon="folder" n={count(n => n.folder === f.id)} />)}
          {ws.subjects.length > 0 && <div className="nav-label">Subjects</div>}
          {ws.subjects.map(s => <Link key={s.id} k={`s:${s.id}`} label={s.name} color={s.color} n={count(n => n.subject === s.id)} />)}
          {tags.length > 0 && <div className="nav-label">Tags</div>}
          {tags.map(t => <Link key={t} k={`t:${t}`} label={`#${t}`} icon="tag" n={count(n => n.tags.includes(t))} />)}
        </nav>
        <div className="n-list">
          <label className="searchbox" style={{ maxWidth: 'none' }}><Icon name="search" size="sm" /><input className="input" placeholder="Search notes" aria-label="Search notes" value={q} onChange={e => setView({ q: e.target.value })} /></label>
          <div className="n-items">
            {list.length === 0 ? <p className="muted small" style={{ padding: 12 }}>{q ? 'No notes match your search.' : 'No notes here yet.'}</p> : list.map(n => (
              <button key={n.id} type="button" className="n-item" aria-current={current?.id === n.id ? 'true' : undefined} onClick={() => setView({ id: n.id })}>
                <div className="t">{n.pinned && <Icon name="pin" size="sm" />}<span className="trunc">{n.title || 'Untitled'}</span>{n.fav && <Icon name="star" size="sm" className="acc" />}</div>
                <div className="x">{excerpt(n.body) || 'Empty note'}</div>
                <div className="m">{ago(n.updated)}{n.subject && ` · ${ws.subjects.find(s => s.id === n.subject)?.name ?? ''}`}</div>
              </button>
            ))}
          </div>
        </div>
        {current ? <Editor key={current.id} note={current} /> : (
          <EmptyState icon="note" title="No notes yet">Capture lecture notes, formulas and checklists.<span className="row" style={{ justifyContent: 'center', marginTop: 10 }}><Button variant="primary" icon="plus" onClick={create}>New note</Button></span></EmptyState>
        )}
      </div>
      {newFolder !== null && (
        <Modal title="New folder" onClose={() => setNewFolder(null)} footer={<><span className="spacer" /><Button onClick={() => setNewFolder(null)}>Cancel</Button><Button variant="primary" disabled={!newFolder.trim()} type="submit" form="folder-form">Create</Button></>}>
          <form id="folder-form" onSubmit={e => { e.preventDefault(); const name = newFolder.trim(); if (!name) return; const f = { id: uid(), name }; update('New folder', w => { w.folders.push(f); }); setView({ filter: `f:${f.id}` }); setNewFolder(null); }}>
            <label className="field"><span className="field-label">Folder name</span><input className="input" autoFocus value={newFolder} onChange={e => setNewFolder(e.target.value)} /></label>
          </form>
        </Modal>
      )}
    </div>
  );
}
