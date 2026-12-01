import { useEffect } from 'react';
import { isTypingTarget, performUndo } from './actions';
import { navigate } from './router';

/**
 * Global keyboard shortcuts.
 *  - Ctrl+Z: undo the last workspace change (native text undo still works inside fields).
 *  - Ctrl+, : open Settings.
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey && !isTypingTarget(e.target)) { e.preventDefault(); performUndo(); }
      else if (e.key === ',') { e.preventDefault(); navigate('settings'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
