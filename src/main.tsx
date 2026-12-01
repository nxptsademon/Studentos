import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { ToolsWindow } from '@/tools/ToolsWindow';
import { windowLabel } from '@/platform/desktop';
import { boot } from '@/state/workspace';
import { unlockAudioOnGesture } from '@/platform/sound';
import 'katex/dist/katex.min.css';
import '@/styles/tokens.css';
import '@/styles/app.css';

const isTools = windowLabel() === 'mini';
if (!isTools) void boot();
unlockAudioOnGesture();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isTools ? <ToolsWindow /> : <App />}
  </StrictMode>
);
