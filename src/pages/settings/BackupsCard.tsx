import { useCallback, useEffect, useState } from 'react';
import { ago } from '@/core/dates';
import { createSampleWorkspace } from '@/core/seed';
import { fromLegacyBackup, normalizeWorkspace, WorkspaceError } from '@/core/workspace';
import type { Prefs } from '@/core/types';
import { autostart, chooseFolder, defaultBackupDir, isDesktop, listBackups, openFolder, readBackup, type BackupInfo } from '@/platform/desktop';
import { replaceWorkspace, update } from '@/state/workspace';
import { runBackup } from '@/app/desktopServices';
import { Button, Card, Switch } from '@/ui/kit';
import { Confirm } from '@/ui/Modal';
import { toast } from '@/ui/toast';
import { sizeLabel } from '@/pages/files/fileStore';

/** Daily automatic backups, restore, and start-with-Windows (desktop only). */
export function BackupsCard({ p }: { p: Prefs }) {
  const [list, setList] = useState<BackupInfo[]>([]);
  const [dir, setDir] = useState('');
  const [restore, setRestore] = useState<BackupInfo | null>(null);
  const [auto, setAuto] = useState<boolean | null>(null);
  const b = p.backup;
  const refresh = useCallback(() => {
    if (!isDesktop()) return;
    void listBackups(b.dir).then(setList, () => setList([]));
    void defaultBackupDir().then(d => setDir(b.dir || d), () => undefined);
  }, [b.dir]);
  useEffect(refresh, [refresh, b.last]);
  useEffect(() => { void autostart().then(a => a?.isEnabled().then(setAuto)).catch(() => setAuto(null)); }, []);

  if (!isDesktop()) return <Card title="Automatic backups" icon="hdd"><p className="small muted">Daily backups and start-with-Windows are available in the Windows app.</p></Card>;

  const doRestore = async (bk: BackupInfo) => {
    try {
      const raw: unknown = JSON.parse(await readBackup(bk.path));
      const ws = typeof raw === 'object' && raw !== null && 'schemaVersion' in raw ? normalizeWorkspace(raw, createSampleWorkspace) : fromLegacyBackup(raw, createSampleWorkspace);
      replaceWorkspace(ws);
      toast('Backup restored', { icon: 'reset', body: `${bk.name} · Ctrl+Z to go back` });
    } catch (e) { toast('Couldn’t restore that backup', { icon: 'info', body: e instanceof WorkspaceError ? e.message : String(e) }); }
    setRestore(null);
  };
  const toggleAuto = async (v: boolean) => {
    const a = await autostart();
    if (!a) return;
    try { if (v) await a.enable(); else await a.disable(); setAuto(await a.isEnabled()); }
    catch (e) { toast('Couldn’t change start-up setting', { icon: 'info', body: String(e) }); }
  };

  return (
    <>
      <Card title="Start with Windows" icon="monitor">
        <div className="pref"><div><div className="t">Open StudentOS when I sign in</div><div className="s">Starts quietly in the system tray so reminders work all day.</div></div>
          <Switch label="Start with Windows" checked={!!auto} onChange={v => void toggleAuto(v)} /></div>
      </Card>
      <Card title="Automatic backups" icon="hdd" className="mt" action={<Button size="sm" icon="hdd" onClick={() => void runBackup(true).then(refresh)}>Back up now</Button>}>
        <div className="pref"><div><div className="t">Back up every day</div><div className="s">{b.last ? `Last backup ${b.last}` : 'No backup yet'} · keeps the newest {b.keep}</div></div>
          <Switch label="Daily backups" checked={b.enabled} onChange={v => update('Toggle daily backups', w => { w.prefs.backup.enabled = v; })} /></div>
        <div className="pref"><div><div className="t">Keep</div><div className="s">Older backups are deleted automatically.</div></div>
          <select className="input" value={b.keep} onChange={e => { const v = Number(e.target.value); update('Change backups kept', w => { w.prefs.backup.keep = v; }); }}>
            {[7, 14, 30, 60].map(n => <option key={n} value={n}>{n} backups</option>)}
          </select></div>
        <div className="pref"><div style={{ minWidth: 0 }}><div className="t">Backup folder</div><div className="s">Choose a OneDrive or Google Drive folder to keep a copy in the cloud.</div><div className="path" style={{ marginTop: 6 }}>{dir}</div></div>
          <div className="row">
            <Button size="sm" icon="folder" onClick={() => void chooseFolder('Choose a backup folder').then(d => { if (d) update('Change backup folder', w => { w.prefs.backup.dir = d; }); })}>Change…</Button>
            {b.dir && <Button size="sm" variant="ghost" onClick={() => update('Reset backup folder', w => { w.prefs.backup.dir = ''; })}>Default</Button>}
            <Button size="sm" variant="ghost" iconOnly icon="ext" title="Open folder" onClick={() => void openFolder(dir)} />
          </div></div>
        {list.length > 0 && (
          <div className="list" style={{ marginTop: 8 }}>
            {list.slice(0, 8).map(x => (
              <div key={x.path} className="li"><span className="mono small" style={{ flex: 1 }}>{x.name}</span><span className="faint tiny">{sizeLabel(x.size)} · {ago(x.modified)}</span>
                <Button size="sm" icon="reset" onClick={() => setRestore(x)}>Restore</Button></div>
            ))}
          </div>
        )}
      </Card>
      {restore && <Confirm title="Restore this backup?" confirmLabel="Restore" onCancel={() => setRestore(null)} onConfirm={() => void doRestore(restore)}>Your current data is replaced with {restore.name}. You can undo this with Ctrl+Z.</Confirm>}
    </>
  );
}
