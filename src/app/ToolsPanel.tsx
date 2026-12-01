import { useRef, useState, type PointerEvent } from 'react';
import { Calculator } from '@/tools/Calculator';
import { isDesktop, toggleToolsWindow } from '@/platform/desktop';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';

/** Floating, draggable calculator inside the app (stays above every page). */
export function ToolsPanel({ onClose }: { onClose: () => void }) {
  const [pos, setPos] = useState(() => ({ x: Math.max(16, window.innerWidth - 380), y: 64 }));
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({ x: Math.min(window.innerWidth - 120, Math.max(0, e.clientX - drag.current.dx)), y: Math.min(window.innerHeight - 60, Math.max(0, e.clientY - drag.current.dy)) });
  };
  return (
    <div className="float-panel" style={{ left: pos.x, top: pos.y }} role="dialog" aria-label="Calculator">
      <div className="float-head" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }}>
        <Icon name="calc" size="sm" />Calculator<span className="spacer" />
        {isDesktop() && <Button size="sm" variant="ghost" iconOnly icon="popout" title="Pop out — stays on top of other apps (Ctrl+Shift+K)" onClick={() => { void toggleToolsWindow(); onClose(); }} />}
        <Button size="sm" variant="ghost" iconOnly icon="x" title="Close" onClick={onClose} />
      </div>
      <div className="float-body"><Calculator compact /></div>
    </div>
  );
}
