import { Modal } from '@/ui/Modal';

const KEYS: [string, string][] = [
  ['Ctrl + K', 'Search everything'], ['Ctrl + Shift + K', 'Calculator & tools window (on top of other apps)'], ['Ctrl + Shift + Space', 'Quick add a task — works anywhere in Windows'], ['Ctrl + N', 'New task'], ['Ctrl + Z', 'Undo the last change'], ['Ctrl + ,', 'Settings'], ['Ctrl + /', 'This list of shortcuts'],
  ['Esc', 'Close a dialog'], ['Space', 'Flip a flashcard · pause fullscreen focus'], ['1 – 4', 'Grade or answer a flashcard'], ['Enter', 'Next card / confirm']
];
export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <div className="list">{KEYS.map(([k, d]) => <div key={k} className="li"><span style={{ flex: 1 }} className="small">{d}</span><kbd>{k}</kbd></div>)}</div>
    </Modal>
  );
}
