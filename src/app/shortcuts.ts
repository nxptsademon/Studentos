import { useEffect } from 'react';
import { isTypingTarget, performUndo } from './actions';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { navigate, openHelp, openSearch, toggleTools } from './router';
import { isDesktop } from '@/platform/desktop';

/**
 * Global keyboard shortcuts.
 *  - Ctrl+Z: undo the last workspace change (native text undo still works inside fields).
 *  - Ctrl+K: search everything.
 *  - Ctrl+N: new task.
 *  - Ctrl+, : open Settings.
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.ctrlKey && !isTypingTarget(e.target) && !document.querySelector('.modal')) { openHelp(); return; }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey && !isTypingTarget(e.target)) { e.preventDefault(); performUndo(); }
      else if (e.key === '/') { e.preventDefault(); openHelp(); }
      else if (k === 'k' && e.shiftKey) { e.preventDefault(); if (!isDesktop()) toggleTools(); /* on Windows the global hotkey opens the tools window */ }
      else if (k === 'k') { e.preventDefault(); openSearch(); }
      else if (e.key === ',') { e.preventDefault(); navigate('settings'); }
      else if (k === 'n' && !e.shiftKey && !document.querySelector('.modal')) { e.preventDefault(); openTaskEditor(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
