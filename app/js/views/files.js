/* Files: uploads, image gallery, PDF viewer (pdf.js), audio player */
'use strict';
UI.blobs = {}; UI.fileObjs = {};
const fileUrl = f => UI.blobs[f.id] || safeUrl(f.url) || '';
V.files = {
  title: 'Files',
  render() {
    const k = UI.fileKind || 'all';
    const match = f => k === 'all' || (k === 'img' && /image/.test(f.type)) || (k === 'pdf' && /pdf/.test(f.type)) || (k === 'audio' && /audio/.test(f.type)) || (k === 'doc' && !/image|pdf|audio/.test(f.type));
    const list = S.files.filter(match); const total = sum(S.files.map(f => f.size));
    return C.head('Files', S.files.length + ' files · ' + fmtBytes(total) + (CAP.assets ? ' · stored with your workspace' : ''), C.btn('Upload', 'uploadFiles', 'pri', 'ul')) +
      '<div class="drop" id="drop" data-act="uploadFiles" role="button" tabindex="0">' + ic('ul', 'lg') + '<div style="margin-top:6px"><b>Drop files here</b> or click to upload</div><div class="faint small">PDFs, images, audio and documents. Files attached to tasks, notes and activities show up here too.</div></div>' +
      '<div class="toolbar" style="margin-top:16px">' + C.seg([['all', 'All'], ['img', 'Images'], ['pdf', 'PDFs'], ['audio', 'Audio'], ['doc', 'Other']], k, 'fileKind') + '</div>' +
      (list.length ? '<div class="gallery">' + list.map(f => { const u = fileUrl(f); return '<div class="fthumb" data-act="openFile" data-id="' + f.id + '"><div class="pv">' + (/image/.test(f.type) && u ? '<img alt="" loading="lazy" src="' + esc(u) + '">' : ic(fileIcon(f.type))) + '</div><div class="nm trunc">' + esc(f.name) + '</div><div class="faint tiny" style="padding:0 10px 9px">' + fmtBytes(f.size) + ' · ' + D.fmt(f.added) + (f.ref ? ' · ' + esc(f.ref) : '') + '</div></div>'; }).join('') + '</div>' : C.empty('folder', 'No files yet', 'Upload lecture slides, readings or photos of the whiteboard.')) +
      (CAP.assets ? '' : '<p class="note-sample">Large files are kept for this session only unless StudentOS is opened from claude.ai, where uploads are stored with your workspace.</p>');
  },
  mount(v) {
    const d = $('#drop', v); if (!d) return;
    d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over'); });
    d.addEventListener('dragleave', () => d.classList.remove('over'));
    d.addEventListener('drop', async e => { e.preventDefault(); d.classList.remove('over'); await uploadList(Array.from(e.dataTransfer.files || [])); });
  }
};
async function uploadList(fs) { if (!fs.length) return; for (const f of fs) { const r = await storeFile(f, { ref: '' }); UI.blobs[r.id] = URL.createObjectURL(f); UI.fileObjs[r.id] = f; } toast('Uploaded ' + plural(fs.length, 'file'), '', 'ul'); rerender(); }
A.uploadFiles = async () => uploadList(await pickFiles());
A.fileKind = el => { UI.fileKind = el.dataset.v; rerender(); };
A.openFile = (el, e) => {
  e && e.stopPropagation && e.stopPropagation();
  const f = S.files.find(x => x.id === el.dataset.id); if (!f) return; const u = fileUrl(f);
  let body;
  if (!u) body = C.empty(fileIcon(f.type), 'Preview not available', 'This file was too large to keep without workspace storage. Re-upload it to view it in this session.');
  else if (/image/.test(f.type)) { const imgs = S.files.filter(x => /image/.test(x.type) && fileUrl(x)); const i = imgs.indexOf(f); body = '<div style="text-align:center"><img alt="" src="' + esc(u) + '" style="max-width:100%;max-height:68vh;border-radius:12px"></div>' + (imgs.length > 1 ? '<div class="row" style="justify-content:center;margin-top:12px">' + C.btn('Previous', 'galNav', 'sm', 'left', 'data-id="' + imgs[(i - 1 + imgs.length) % imgs.length].id + '"') + '<span class="faint small">' + (i + 1) + ' / ' + imgs.length + '</span>' + C.btn('Next', 'galNav', 'sm', 'right', 'data-id="' + imgs[(i + 1) % imgs.length].id + '"') + '</div>' : ''); }
  else if (/pdf/.test(f.type)) body = '<div class="pdfv" id="pdfv"><div class="row"><span class="typing"><i></i><i></i><i></i></span><span class="faint small">Loading PDF…</span></div></div>';
  else if (/audio/.test(f.type)) body = '<audio controls src="' + esc(u) + '" style="width:100%"></audio>';
  else body = C.empty('file', f.name, fmtBytes(f.size) + ' · ' + esc(f.type) + '. Download it to open in another app.');
  modal(f.name, body, '<span class="faint small sp">' + fmtBytes(f.size) + ' · added ' + D.fmt(f.added) + '</span><button class="btn danger" data-act="delFile" data-id="' + f.id + '">' + ic('trash', 'sm') + 'Delete</button>' + (CAP.downloads && u ? '<button class="btn" data-act="dlFile" data-id="' + f.id + '">' + ic('dl', 'sm') + 'Download</button>' : '') + '<button class="btn pri" data-act="closeModal">Close</button>', { wide: true, nofocus: true });
  if (/pdf/.test(f.type) && u) renderPdf(f);
};
A.galNav = el => { closeModal(); A.openFile(el); };
A.delFile = el => { const f = S.files.find(x => x.id === el.dataset.id); confirmBox('Delete file?', f.name + ' will be removed from StudentOS.', 'Delete', async () => { S.files = S.files.filter(x => x.id !== f.id); try { if (f.assetId && CAP.assets) await CAP.assets.delete(f.assetId); } catch (e) { } Store.save('files'); closeModal(); rerender(); }); };
A.dlFile = async el => { const f = S.files.find(x => x.id === el.dataset.id); try { const bytes = await fileBytes(f); await CAP.downloads.save({ filename: f.name, data: new Blob([bytes], { type: f.type }) }); } catch (e) { toast('Download didn’t start', (e && e.message) || '', 'dl'); } };
async function fileBytes(f) {
  if (UI.fileObjs[f.id]) return new Uint8Array(await UI.fileObjs[f.id].arrayBuffer());
  const u = safeUrl(f.url);
  if (u.startsWith('data:')) { const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  const r = await fetch(u); return new Uint8Array(await r.arrayBuffer());
}
let pdfLoading = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfLoading) return pdfLoading;
  const base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const add = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  pdfLoading = add(base + 'pdf.min.js').then(() => add(base + 'pdf.worker.min.js')).then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; return window.pdfjsLib; });
  pdfLoading.catch(() => { pdfLoading = null; });
  return pdfLoading;
}
async function renderPdf(f) {
  const box = $('#pdfv');
  try {
    const [lib, bytes] = await Promise.all([loadPdfJs(), fileBytes(f)]);
    const doc = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise; if (!document.body.contains(box)) return;
    box.innerHTML = '<div class="faint small">' + plural(doc.numPages, 'page') + '</div>';
    const W = Math.min(820, box.clientWidth - 28);
    for (let p = 1; p <= Math.min(doc.numPages, 60); p++) {
      const page = await doc.getPage(p); const vp0 = page.getViewport({ scale: 1 }); const sc = W / vp0.width * (window.devicePixelRatio || 1); const vp = page.getViewport({ scale: sc });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = W + 'px'; box.appendChild(c);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; if (!document.body.contains(box)) return;
    }
  } catch (e) { if (box) box.innerHTML = C.empty('pdf', 'Couldn’t open this PDF', 'The PDF viewer failed to load. ' + esc((e && e.message) || '')); }
}
