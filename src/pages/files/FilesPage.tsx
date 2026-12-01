import { useEffect, useMemo, useState } from 'react';
import { fmt } from '@/core/dates';
import type { StoredFile } from '@/core/types';
import { attachmentUrl, isDesktop } from '@/platform/desktop';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Button, EmptyState } from '@/ui/kit';
import { Confirm } from '@/ui/Modal';
import { Calculator } from '@/tools/Calculator';
import { addFiles, deleteFile, openExternally, sizeLabel, useViewedFile, viewable, viewFile } from './fileStore';

const iconFor = (f: StoredFile): IconName => (f.type.startsWith('image/') ? 'img' : f.type === 'application/pdf' ? 'note' : f.type.startsWith('video/') || f.type.startsWith('audio/') ? 'play' : 'folder');

function Viewer({ file }: { file: StoredFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    setUrl(null); setErr('');
    attachmentUrl(file.id).then(u => { if (alive) setUrl(u); }, e => { if (alive) setErr(String(e)); });
    return () => { alive = false; };
  }, [file.id]);
  if (err) return <EmptyState icon="info" title="Couldn’t load this file">{err}</EmptyState>;
  if (!url) return <div className="center-screen"><div className="spinner" /></div>;
  if (!viewable(file)) return (
    <EmptyState icon="folder" title={`${file.name} opens in its own app`}>Word, PowerPoint and similar files open in the program installed on your PC.
      <span className="row" style={{ justifyContent: 'center', marginTop: 10 }}><Button variant="primary" icon="ext" onClick={() => void openExternally(file.id)}>Open</Button></span>
    </EmptyState>
  );
  if (file.type.startsWith('image/')) return <div className="fv-img"><img src={url} alt={file.name} /></div>;
  if (file.type.startsWith('video/')) return <video className="fv-media" src={url} controls />;
  if (file.type.startsWith('audio/')) return <div className="center-screen"><audio src={url} controls /></div>;
  return <iframe className="fv-frame" src={url} title={file.name} />;
}

export function FilesPage() {
  const ws = useWorkspace(w => w);
  const viewed = useViewedFile();
  const [subject, setSubject] = useState('');
  const [q, setQ] = useState('');
  const [calc, setCalc] = useState(true);
  const [confirm, setConfirm] = useState<StoredFile | null>(null);
  const files = useMemo(() => ws.files.filter(f => f.local && (!subject || f.ref === subject) && (!q || f.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.added.localeCompare(a.added)), [ws.files, subject, q]);
  const current = viewed ? ws.files.find(f => f.id === viewed) : undefined;
  const subj = (id?: string) => ws.subjects.find(s => s.id === id);

  if (current) {
    return (
      <div className="page wide fv-page">
        <div className="row" style={{ marginBottom: 10 }}>
          <Button size="sm" variant="ghost" icon="left" onClick={() => viewFile(null)}>All files</Button>
          <b className="trunc" style={{ flex: 1 }}>{current.name}</b>
          <Button size="sm" icon={calc ? 'x' : 'calc'} onClick={() => setCalc(c => !c)}>{calc ? 'Hide calculator' : 'Calculator'}</Button>
          <Button size="sm" icon="ext" onClick={() => void openExternally(current.id)}>Open in app</Button>
        </div>
        <div className={`fv${calc ? ' with-calc' : ''}`}>
          <div className="fv-main card"><Viewer file={current} /></div>
          {calc && <div className="card fv-side"><Calculator /></div>}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Files</h1><p>Worksheets, slides and readings — open them with the calculator right beside.</p></div>
        <Button variant="primary" icon="plus" onClick={() => void addFiles(subject)}>Add files</Button>
      </div>
      {!isDesktop() && <div className="notice" style={{ marginBottom: 14 }}><Icon name="info" size="sm" /><span>Files are stored on your PC by the Windows app, so this page works there.</span></div>}
      <div className="toolbar">
        <label className="searchbox"><Icon name="search" size="sm" /><input className="input" placeholder="Search files" value={q} aria-label="Search files" onChange={e => setQ(e.target.value)} /></label>
        <select className="input" aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)}><option value="">All subjects</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      {files.length === 0 ? <EmptyState icon="folder" title={q || subject ? 'No files match' : 'No files yet'}>Add PDFs, images or documents. They’re copied into StudentOS so they stay available even if you move the originals.</EmptyState> : (
        <div className="card tlist">
          {files.map(f => (
            <div key={f.id} className="trow file-row" role="button" tabIndex={0} onClick={() => viewFile(f.id)} onKeyDown={e => { if (e.key === 'Enter') viewFile(f.id); }}>
              <span className="conn-ic sm"><Icon name={iconFor(f)} size="sm" /></span>
              <div className="trow-main"><div className="t trunc">{f.name}</div><div className="meta">{sizeLabel(f.size)} · added {fmt(f.added)}</div></div>
              <select className="input sm" aria-label={`Subject for ${f.name}`} value={f.ref ?? ''} onClick={e => e.stopPropagation()} onChange={e => { const v = e.target.value; update('Change file subject', w => { const x = w.files.find(y => y.id === f.id); if (x) x.ref = v; }); }}>
                <option value="">No subject</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {subj(f.ref) && <i className="dot" style={{ ['--c' as string]: subj(f.ref)!.color }} />}
              <Button size="sm" variant="ghost" iconOnly icon="ext" title="Open in its app" onClick={e => { e.stopPropagation(); void openExternally(f.id); }} />
              <Button size="sm" variant="ghost" iconOnly icon="trash" title="Delete file" onClick={e => { e.stopPropagation(); setConfirm(f); }} />
            </div>
          ))}
        </div>
      )}
      {confirm && <Confirm title="Delete file?" confirmLabel="Delete permanently" onCancel={() => setConfirm(null)} onConfirm={() => { void deleteFile(confirm.id); setConfirm(null); }}>“{confirm.name}” will be removed from StudentOS. This can’t be undone. The original file you added is not affected.</Confirm>}
    </div>
  );
}
