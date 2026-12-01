import type { AlertSound, Prefs } from '@/core/types';
import { notify } from '@/platform/notify';
import { playSound, SOUND_OPTIONS } from '@/platform/sound';
import { update } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button, Card, Switch } from '@/ui/kit';

function SoundPicker({ value, volume, onChange }: { value: AlertSound; volume: number; onChange: (s: AlertSound) => void }) {
  return (
    <div className="sound-grid" role="radiogroup">
      {SOUND_OPTIONS.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-pressed={value === o.id} className="sound-opt"
          onClick={() => { onChange(o.id); playSound(o.id, volume); }}>
          <Icon name={o.id === 'none' ? 'vol' : value === o.id ? 'check' : 'play'} size="sm" />
          <span><b className="small">{o.label}</b><small>{o.desc}</small></span>
        </button>
      ))}
    </div>
  );
}

export function SoundsSection({ p }: { p: Prefs }) {
  const a = p.alerts;
  const set = (label: string, fn: (x: Prefs['alerts']) => void) => update(label, w => fn(w.prefs.alerts));
  return (
    <>
      <Card title="Reminder sound" icon="bell" action={<Button size="sm" icon="bell" onClick={() => { playSound(a.reminder, a.volume); void notify('Reminder test', 'This is how StudentOS reminders look and sound.'); }}>Test reminder</Button>}>
        <p className="small muted" style={{ marginBottom: 12 }}>Plays with every reminder notification. Click a sound to hear it. Each reminder can also have its own sound.</p>
        <SoundPicker value={a.reminder} volume={a.volume} onChange={s => set('Change reminder sound', x => { x.reminder = s; })} />
      </Card>
      <Card title="Focus timer sound" icon="timer" className="mt">
        <p className="small muted" style={{ marginBottom: 12 }}>Plays when a focus session or break ends.</p>
        <SoundPicker value={a.timer} volume={a.volume} onChange={s => set('Change timer sound', x => { x.timer = s; })} />
      </Card>
      <Card title="Volume & notifications" icon="vol" className="mt">
        <div className="pref"><div><div className="t">Alert volume</div><div className="s">{Math.round(a.volume * 100)}%</div></div>
          <div className="row"><input type="range" min={0} max={100} value={Math.round(a.volume * 100)} aria-label="Alert volume" onChange={e => { const v = Number(e.target.value) / 100; set('Change alert volume', x => { x.volume = v; }); }} onMouseUp={() => playSound(a.reminder, a.volume)} /></div></div>
        <div className="pref"><div><div className="t">Break reminders</div><div className="s">Start breaks automatically after a focus session.</div></div>
          <Switch label="Break reminders" checked={p.breakReminders} onChange={v => update('Toggle break reminders', w => { w.prefs.breakReminders = v; })} /></div>
        <div className="pref"><div><div className="t">Keep running in the system tray</div><div className="s">When you close the window, StudentOS stays in the tray (next to the clock) so reminders and the timer keep working. Right-click the tray icon to quit.</div></div>
          <Switch label="Keep running in the tray" checked={p.closeToTray} onChange={v => update('Toggle tray mode', w => { w.prefs.closeToTray = v; })} /></div>
        <p className="small muted" style={{ marginTop: 8 }}>Reminders show as Windows notifications while StudentOS is running — minimised or in the tray. If you don’t see them, check Windows Settings → System → Notifications → StudentOS.</p>
      </Card>
    </>
  );
}
