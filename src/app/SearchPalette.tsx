import { useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { openNote } from '@/pages/notes/viewState';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { navigate } from './router';
import { search, type Hit } from './search';

/** Ctrl+K command palette. */
export function SearchPalette({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const hits = useMemo(() => search(ws, q), [ws, q]);
  useEffect(() => setI(0), [q]);
  const go = (h: Hit | undefined) => {
    if (!h) return;
    onClose();
    if (h.noteId) openNote(h.noteId);
    navigate(h.page, h.section);
    if (h.taskId) openTaskEditor(h.taskId);
  };
  return (
    <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search">
        <div className="pal-in"><Icon name="search" />
          <input autoFocus placeholder="Search tasks, notes, subjects, decks, pages…" value={q} aria-label="Search"
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(hits.length - 1, x + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
              else if (e.key === 'Enter') go(hits[i]);
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="pal-list" role="listbox">
          {hits.length === 0 ? <p className="muted small" style={{ padding: 16 }}>No results for “{q}”.</p> : hits.map((h, k) => (
            <button key={`${h.kind}${h.id}`} type="button" role="option" aria-selected={k === i} className="pal-item" onMouseEnter={() => setI(k)} onClick={() => go(h)}>
              <Icon name={h.icon} size="sm" /><span className="t trunc">{h.title}</span><span className="s trunc">{h.sub}</span><span className="tag">{h.kind}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
