import { useState } from 'react';
import { createEmptyWorkspace } from '@/core/seed';
import { PRESETS, WALLPAPERS } from '@/core/themes';
import { replaceWorkspace, update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/kit';
import { Modal } from '@/ui/Modal';

/** First-run welcome: name, look, and whether to keep the sample data. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const ws = useWorkspace(w => w);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [start, setStart] = useState<'sample' | 'empty'>('empty');
  const finish = () => {
    const theme = { theme: ws.prefs.theme, accent: ws.prefs.accent, look: ws.prefs.look };
    if (start === 'empty') {
      const fresh = createEmptyWorkspace(name.trim());
      replaceWorkspace({ ...fresh, prefs: { ...fresh.prefs, ...theme, greetName: name.trim() } });
    } else if (name.trim()) update(null, w => { w.prefs.greetName = name.trim(); });
    onDone();
  };
  const steps = [
    <div key="0" className="onb">
      <span className="onb-logo"><Icon name="cap" size="lg" /></span>
      <h2>Welcome to StudentOS</h2>
      <p className="muted">Your timetable, tasks, notes, flashcards and focus timer in one place — saved on this PC, works offline.</p>
      <label className="field" style={{ width: '100%', marginTop: 8 }}><span className="field-label">What should we call you?</span>
        <input className="input" autoFocus value={name} placeholder="Your first name" onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') setStep(1); }} /></label>
    </div>,
    <div key="1" className="onb">
      <h2>Pick a look</h2>
      <p className="muted">You can change it any time in Settings → Themes.</p>
      <div className="theme-grid" style={{ width: '100%' }}>
        {PRESETS.slice(0, 6).map(t => {
          const on = ws.prefs.accent === t.accent && ws.prefs.theme === t.theme;
          const dark = t.theme === 'dark' || t.theme === 'amoled';
          return (
            <button key={t.id} type="button" className="theme-card" aria-pressed={on} onClick={() => update(null, w => { w.prefs.theme = t.theme; w.prefs.accent = t.accent; w.prefs.look = { ...t.look }; })}>
              <div className="sw-prev" style={{ ['--p-side' as string]: t.look.sidebar || (dark ? '#0b0b0d' : '#ececee'), ['--p-bg' as string]: WALLPAPERS.find(x => x.id === t.look.wall)?.css || (dark ? t.look.bgDark || '#0f0f11' : t.look.bgLight || '#f3f3f4'), ['--p-card' as string]: dark ? '#1d1d21' : '#fff', ['--p-acc' as string]: t.accent }}><i /><i /></div>
              <span className="nm"><i className="dot" style={{ ['--c' as string]: t.accent }} />{t.name}</span>
            </button>
          );
        })}
      </div>
    </div>,
    <div key="2" className="onb">
      <h2>How do you want to start?</h2>
      <div className="col-gap" style={{ width: '100%' }}>
        <label className="opt-row"><input type="radio" name="start" checked={start === 'empty'} onChange={() => setStart('empty')} /><span><b>Start fresh</b><br /><span className="small muted">An empty workspace. Add your subjects, or import your timetable from Excel.</span></span></label>
        <label className="opt-row"><input type="radio" name="start" checked={start === 'sample'} onChange={() => setStart('sample')} /><span><b>Explore with sample data</b><br /><span className="small muted">A demo student with classes, tasks, notes and flashcards. Clear it later in Settings → Data.</span></span></label>
      </div>
    </div>
  ];
  return (
    <Modal title={`Step ${step + 1} of 3`} onClose={finish}
      footer={<>
        <div className="dots">{[0, 1, 2].map(i => <i key={i} className={i === step ? 'on' : ''} />)}</div>
        <span className="spacer" />
        {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
        {step < 2 ? <Button variant="primary" icon="right" onClick={() => setStep(step + 1)}>Next</Button> : <Button variant="accent" icon="check" onClick={finish}>Let’s go</Button>}
      </>}>
      {steps[step]}
    </Modal>
  );
}
