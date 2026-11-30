/* Notes: markdown editor with live preview, LaTeX, tables, checklists, code, images, attachments, voice dictation */
'use strict';
function noteList() {
  const f = UI.noteFolder || 'all', q = (UI.noteQ || '').toLowerCase();
  return S.notes.filter(n => {
    if (f === 'pinned' && !n.pinned) return false; if (f === 'fav' && !n.fav) return false;
    if (f.startsWith('f:') && n.folder !== f.slice(2)) return false; if (f.startsWith('s:') && n.subject !== f.slice(2)) return false; if (f.startsWith('t:') && !n.tags.includes(f.slice(2))) return false;
    if (q && !(n.title + ' ' + n.body + ' ' + n.tags.join(' ')).toLowerCase().includes(q)) return false; return true;
  }).sort((a, b) => (b.pinned - a.pinned) || b.updated - a.updated);
}
function excerpt(b) { return b.replace(/```[\s\S]*?```/g, ' ').replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/[#>*`|\-\[\]$\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140); }
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
V.notes = {
  title: 'Notes',
  render() {
    const list = noteList(); const f = UI.noteFolder || 'all';
    if (!UI.noteId || !S.notes.find(n => n.id === UI.noteId)) UI.noteId = (list[0] || S.notes[0] || {}).id;
    const n = S.notes.find(x => x.id === UI.noteId);
    const tags = Array.from(new Set(S.notes.flatMap(x => x.tags))).sort();
    const cnt = fn => S.notes.filter(fn).length;
    const link = (k, l, i, c) => '<a class="' + (f === k ? 'on' : '') + '" data-act="noteFolder" data-k="' + esc(k) + '">' + ic(i, 'sm') + '<span class="trunc">' + esc(l) + '</span><span class="c">' + c + '</span></a>';
    const side = '<nav class="n-side" aria-label="Note folders">' + link('all', 'All notes', 'note', S.notes.length) + link('pinned', 'Pinned', 'pin', cnt(x => x.pinned)) + link('fav', 'Favorites', 'star', cnt(x => x.fav)) +
      '<div class="nav-label row sb">Folders <button class="btn ghost icon sm" style="width:24px;min-height:24px" data-act="newFolder" aria-label="New folder">' + ic('plus', 'sm') + '</button></div>' + S.folders.map(x => link('f:' + x.id, x.name, 'folder', cnt(y => y.folder === x.id))).join('') +
      '<div class="nav-label">Subjects</div>' + S.subjects.map(s => '<a class="' + (f === 's:' + s.id ? 'on' : '') + '" data-act="noteFolder" data-k="s:' + s.id + '"><span class="dot" style="--c:' + s.color + '"></span><span class="trunc">' + esc(s.name) + '</span><span class="c">' + cnt(y => y.subject === s.id) + '</span></a>').join('') +
      (tags.length ? '<div class="nav-label">Tags</div>' + tags.map(t => link('t:' + t, '#' + t, 'tag', cnt(y => y.tags.includes(t)))).join('') : '') + '</nav>';
    const items = '<div class="n-list"><div class="top2 row"><label class="search sp" style="position:relative">' + '<input class="in" placeholder="Search notes" value="' + esc(UI.noteQ || '') + '" data-in="noteSearch" aria-label="Search notes"></label>' + C.ibtn('plus', 'newNote', 'New note') + '</div><div class="n-items">' + (list.length ? list.map(x => '<div class="n-item ' + (x.id === UI.noteId ? 'on' : '') + '" data-act="openNote" data-id="' + x.id + '"><div class="t">' + (x.pinned ? ic('pin', 'sm') : '') + '<span class="trunc">' + esc(x.title || 'Untitled') + '</span>' + (x.fav ? '<span style="color:var(--acc)">' + ic('star', 'sm') + '</span>' : '') + '</div><div class="x">' + esc(excerpt(x.body)) + '</div><div class="row gap6 tiny faint">' + C.subjBadge(x.subject) + '<span>' + ago(x.updated) + '</span></div></div>').join('') : '<div class="empty" style="margin:12px">' + ic('note') + '<span class="small">No notes here yet</span></div>') + '</div></div>';
    const mode = UI.noteMode || 'split';
    const ed = n ? '<div class="n-ed"><div class="n-tools">' + C.ibtn('left', 'noteBack', 'Back to list', '', 'menu-btn') +
      [['heading', 'H', 'Heading'], ['bold', 'B', 'Bold'], ['italic', 'I', 'Italic'], ['list', 'UL', 'Bulleted list'], ['checklist', 'CL', 'Checklist'], ['table', 'TB', 'Table'], ['code', 'CB', 'Code block'], ['sigma', 'EQ', 'Equation (LaTeX)']].map(([i, k, l]) => C.ibtn(i, 'mdIns', l, 'data-k="' + k + '"')).join('') +
      '<span style="width:1px;height:20px;background:var(--line);margin:0 4px"></span>' + C.ibtn('img', 'noteImage', 'Insert image') + C.ibtn('clip', 'noteAttach', 'Attach file') + (CAP.dictation ? C.ibtn('mic', 'noteDictate', 'Voice note (dictation)', 'id="dictBtn"') : C.ibtn('mic', 'noteAudio', 'Attach a voice recording')) +
      '<span class="sp"></span>' + C.seg([['write', 'Write'], ['split', 'Split'], ['preview', 'Preview']], mode, 'noteMode') + C.ibtn('spark', 'noteAI', 'AI: summarize or make flashcards') + '</div>' +
      '<input class="n-title" value="' + esc(n.title) + '" data-in="noteTitle" placeholder="Untitled" aria-label="Note title">' +
      '<div class="n-meta">' + C.select('nfolder', [['', 'No folder']].concat(S.folders.map(x => [x.id, x.name])), n.folder, 'data-ch="noteField" data-k="folder" style="width:auto;min-height:32px;font-size:13px" aria-label="Folder"') + C.select('nsubj', C.subjOpts(n.subject), n.subject, 'data-ch="noteField" data-k="subject" style="width:auto;min-height:32px;font-size:13px" aria-label="Subject"') +
      '<input class="in" style="width:200px;min-height:32px;font-size:13px" value="' + esc(n.tags.join(', ')) + '" placeholder="tags, comma separated" data-ch="noteField" data-k="tags" aria-label="Tags">' +
      '<span class="sp"></span><button class="btn ghost sm" data-act="notePin" aria-pressed="' + !!n.pinned + '" style="' + (n.pinned ? 'color:var(--acc)' : '') + '">' + ic('pin', 'sm') + (n.pinned ? 'Pinned' : 'Pin') + '</button><button class="btn ghost sm" data-act="noteFav" aria-pressed="' + !!n.fav + '" style="' + (n.fav ? 'color:var(--acc)' : '') + '">' + ic('star', 'sm') + (n.fav ? 'Favorite' : 'Favorite') + '</button>' + C.ibtn('copy', 'noteCopy', 'Copy markdown') + C.ibtn('trash', 'noteDelete', 'Delete note') + '</div>' +
      ((n.attachments || []).length ? '<div class="attach">' + n.attachments.map(id => S.files.find(f => f.id === id)).filter(Boolean).map(f => '<span class="file-chip" data-act="openFile" data-id="' + f.id + '">' + ic(fileIcon(f.type), 'sm') + '<span class="trunc">' + esc(f.name) + '</span><span class="faint tiny">' + fmtBytes(f.size) + '</span></span>').join('') + '</div>' : '') +
      '<div class="n-panes ' + (mode === 'split' ? 'split' : '') + '">' + (mode !== 'preview' ? '<textarea class="n-src" data-in="noteBody" spellcheck="true" aria-label="Note content (markdown)">' + esc(n.body) + '</textarea>' : '') + (mode !== 'write' ? '<div class="md" id="mdPrev">' + md(n.body, { interactive: true }) + '</div>' : '') + '</div></div>' : '<div class="empty" style="margin:24px">' + ic('note') + '<b>No note selected</b>' + C.btn('New note', 'newNote', 'sm', 'plus') + '</div>';
    return C.head('Notes', S.notes.length + ' notes · Markdown, LaTeX ($x^2$), tables, checklists and code', C.btn('New note', 'newNote', 'pri', 'plus')) + '<div class="notes ' + (UI.noteEditing ? 'editing' : '') + '">' + side + items + ed + '</div>';
  },
  mount(v) { const p = $('#mdPrev', v); p && typeset(p); }
};
const curNote = () => S.notes.find(n => n.id === UI.noteId);
const saveNote = debounce(() => Store.save('notes'), 700);
const updPreview = debounce(() => { const n = curNote(), p = $('#mdPrev'); if (n && p) { p.innerHTML = md(n.body, { interactive: true }); typeset(p); } }, 250);
A.noteFolder = el => { UI.noteFolder = el.dataset.k; UI.noteId = null; rerender(); };
A.noteSearch = debounce(el => { UI.noteQ = el.value; rerender(); const i = $('[data-in=noteSearch]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 180);
A.openNote = el => { UI.noteId = el.dataset.id; UI.noteEditing = true; rerender(); };
A.noteBack = () => { UI.noteEditing = false; rerender(); };
A.noteMode = el => { UI.noteMode = el.dataset.v; rerender(); };
A.noteTitle = el => { const n = curNote(); n.title = el.value; n.updated = Date.now(); saveNote(); };
A.noteBody = el => { const n = curNote(); n.body = el.value; n.updated = Date.now(); saveNote(); updPreview(); };
A.noteField = el => { const n = curNote(), k = el.dataset.k; n[k] = k === 'tags' ? el.value.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean) : el.value; n.updated = Date.now(); Store.save('notes'); rerender(); };
A.notePin = () => { const n = curNote(); n.pinned = !n.pinned; Store.save('notes'); rerender(); };
A.noteFav = () => { const n = curNote(); n.fav = !n.fav; Store.save('notes'); rerender(); };
A.noteCopy = async () => { try { await navigator.clipboard.writeText(curNote().body); toast('Copied as Markdown', '', 'copy'); } catch (e) { toast('Copy was blocked', 'Select the text and copy it manually.', 'copy'); } };
A.noteDelete = () => { const n = curNote(); confirmBox('Delete note?', '“' + (n.title || 'Untitled') + '” will be deleted.', 'Delete', () => { S.notes = S.notes.filter(x => x.id !== n.id); UI.noteId = null; Store.save('notes'); rerender(); }); };
A.newNote = () => { const f = UI.noteFolder || ''; const n = { id: uid(), title: '', body: '', folder: f.startsWith('f:') ? f.slice(2) : '', subject: f.startsWith('s:') ? f.slice(2) : '', tags: f.startsWith('t:') ? [f.slice(2)] : [], pinned: false, fav: false, updated: Date.now(), attachments: [] }; S.notes.unshift(n); UI.noteId = n.id; UI.noteEditing = true; UI.noteQ = ''; Store.save('notes'); if (route !== 'notes') go('notes'); else rerender(); setTimeout(() => { const t = $('.n-title'); t && t.focus(); }, 40); };
A.newFolder = () => { const m = modal('New folder', '<form id="fform" data-form="saveFolder">' + C.field('Folder name', C.input('name', '', 'text', 'required autofocus')) + '</form>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="fform">Create</button>'); };
A.saveFolder = form => { const name = formData(form).name.trim(); if (!name) return; const f = { id: uid(), name }; S.folders.push(f); Store.save('folders'); UI.noteFolder = 'f:' + f.id; closeModal(); rerender(); };
A.mdCheck = el => { const n = curNote(); if (!n) return; const lines = n.body.split('\n'); const i = +el.dataset.line; if (lines[i] !== undefined) { lines[i] = lines[i].replace(/\[( |x|X)\]/, m => m === '[ ]' ? '[x]' : '[ ]'); n.body = lines.join('\n'); n.updated = Date.now(); Store.save('notes'); rerender(); } };
function insertAt(text, wrap) {
  const ta = $('.n-src'); if (!ta) { UI.noteMode = 'split'; rerender(); return insertAt(text, wrap); }
  const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e);
  const ins = wrap ? wrap[0] + (sel || text) + wrap[1] : (s && ta.value[s - 1] !== '\n' ? '\n' : '') + text;
  ta.setRangeText(ins, s, e, 'end'); ta.focus(); A.noteBody(ta);
}
A.mdIns = el => ({
  H: () => insertAt('## Heading\n'), B: () => insertAt('bold', ['**', '**']), I: () => insertAt('italic', ['*', '*']), UL: () => insertAt('- Item\n- Item\n'), CL: () => insertAt('- [ ] To do\n- [ ] To do\n'),
  TB: () => insertAt('| Column | Column |\n|---|---|\n| Cell | Cell |\n'), CB: () => insertAt('```\ncode\n```\n'), EQ: () => insertAt('$$\n\\int_a^b f(x)\\,dx = F(b) - F(a)\n$$\n')
})[el.dataset.k]();
A.noteImage = async () => { const [f] = await pickFiles('image/*', false); if (!f) return; const rec = await storeFile(f, { ref: 'note' }); insertAt('![' + f.name.replace(/[\[\]]/g, '') + '](' + rec.url + ')\n'); toast('Image added', rec.assetId ? 'Stored in your files.' : 'Embedded in the note.', 'img'); };
A.noteAttach = async () => { const fs = await pickFiles(); const n = curNote(); for (const f of fs) { const r = await storeFile(f, { ref: 'note' }); n.attachments = (n.attachments || []).concat(r.id); } Store.save('notes'); rerender(); };
A.noteAudio = async () => { const fs = await pickFiles('audio/*', false); if (!fs.length) return; const n = curNote(); const r = await storeFile(fs[0], { ref: 'voice' }); n.attachments = (n.attachments || []).concat(r.id); Store.save('notes'); toast('Voice recording attached', 'Record with your phone’s voice memo app, then attach it here.', 'mic'); rerender(); };
A.noteDictate = el => {
  const d = CAP.dictation; if (!d) return;
  if (UI.dictating) { d.stop().catch(() => { }); return; }
  const n = curNote(); let base = n.body; const start = base && !base.endsWith('\n') ? '\n\n' : ''; base += start + '> 🎙 Voice note · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '\n> '; let finals = '';
  const paint = partial => { n.body = base + finals + (partial ? partial : ''); const ta = $('.n-src'); if (ta) ta.value = n.body; n.updated = Date.now(); updPreview(); };
  d.onFinal && d.onFinal(({ text }) => { finals += text + ' '; paint(''); saveNote(); });
  d.onPartial && d.onPartial(({ text }) => paint(text));
  d.onState && d.onState(({ state }) => { UI.dictating = state === 'listening'; const b = $('#dictBtn'); if (b) b.style.color = UI.dictating ? 'var(--acc)' : ''; if (!UI.dictating) { n.body = base + finals + '\n'; Store.save('notes'); } });
  d.start().catch(err => { UI.dictating = false; if (err && err.code === 'not_granted') { CAP.dictation = null; rerender(); } toast('Dictation unavailable', 'You can type, or attach an audio recording instead.', 'mic'); });
};
A.noteAI = () => { const n = curNote(); if (!n) return; modal('AI tools for this note', '<div class="col">' + [['aiSummarize', 'Summarize this note', 'Get the key points in a few bullets.', 'list'], ['aiCards', 'Generate flashcards', 'Turn this note into a study deck.', 'layers'], ['aiQuiz', 'Quiz me on it', 'Five questions to test yourself.', 'target'], ['aiExplain', 'Explain it more simply', 'A plain-language explanation with an example.', 'bulb']].map(([a, t, s, i]) => '<button class="btn" style="justify-content:flex-start;min-height:60px;text-align:left" data-act="' + a + '" data-id="' + n.id + '">' + ic(i) + '<span><b>' + t + '</b><br><span class="faint small" style="font-weight:400">' + s + '</span></span></button>').join('') + '</div>'); };
