import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { boot } from '@/state/workspace';
import { unlockAudioOnGesture } from '@/platform/sound';
import 'katex/dist/katex.min.css';
import '@/styles/tokens.css';
import '@/styles/app.css';

void boot();
unlockAudioOnGesture();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
