/* School sync page: connected systems, provider directory, import preview, re-sync, disconnect */
'use strict';
const ago2 = t => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const COVER = ['name', 'code', 'teacher', 'room', 'credits', 'schedule', 'grades', 'attendance', 'assignments', 'exams', 'term'];
V.integrations = {
  title: 'School sync',
  render() {
    const conns = integ().connections;
    const card = c => {
      const p = Providers.get(c.provider) || { name: c.provider, icon: 'link' }; const subs = S.subjects.filter(s => s.sync && s.sync.links && s.sync.links[c.id] !== undefined);
      return '<section class="card"><div class="row sb wrap" style="gap:12px"><div class="row" style="min-width:0"><span class="sw-ic">' + ic(p.icon) + '</span><div style="min-width:0"><h3 class="trunc">' + esc(c.label) + '</h3><div class="faint small">' + esc(p.name) + ' · synced ' + ago2(c.lastSync) + '</div></div></div><div class="row wrap">' + C.btn(p.kind === 'file' ? 'Update from new export' : 'Sync now', 'integSync', 'sm', 'refresh', 'data-id="' + c.id + '"') + C.btn('Disconnect', 'integDisconnect', 'sm', 'x', 'data-id="' + c.id + '"') + '</div></div>' +
        '<div class="cover">' + COVER.map(f => { const on = (c.provided || []).includes(f); return '<span class="cv ' + (on ? 'on' : '') + '" title="' + (on ? 'Synced from school' : 'Not provided — enter manually') + '">' + ic(on ? 'check' : 'pen', 'sm') + FIELD_LABEL[f] + '</span>'; }).join('') + '</div>' +
        '<div class="row wrap gap6" style="margin-top:12px">' + subs.map(s => '<button class="chipbtn" data-act="openSubjectFrom" data-id="' + s.id + '"><span class="dot" style="--c:' + s.color + '"></span>' + esc(s.name) + '</button>').join('') + '</div>' +
        (c.stats ? '<p class="faint tiny" style="margin-top:10px">Last sync: ' + [plural(c.stats.created, 'new subject'), plural(c.stats.updated, 'updated subject'), plural(c.stats.tasksNew, 'new assignment'), plural(c.stats.grades, 'grade'), plural(c.stats.exams, 'exam')].join(' · ') + '</p>' : '') + '</section>';
    };
    const ready = Providers.list.filter(p => p.available()), later = Providers.list.filter(p => !p.available());
    const pcard = p => '<article class="card pcard"><div class="row"><span class="sw-ic">' + ic(p.icon) + '</span><div style="min-width:0"><h3>' + esc(p.name) + '</h3><div class="faint small">' + esc(p.tagline) + '</div></div></div><div class="row wrap gap6">' + p.systems.map(x => '<span class="tag">' + esc(x) + '</span>').join('') + '</div><div class="small muted"><b style="color:var(--ink)">Imports:</b> ' + p.provides.map(f => FIELD_LABEL[f]).join(', ') + '</div><details class="small"><summary>How to get it</summary><p class="muted" style="margin-top:6px">' + p.guide + '</p></details><div class="sp"></div>' + (p.available() ? C.btn(p.kind === 'file' ? 'Choose files' : 'Connect', 'integConnect', 'pri sm', p.kind === 'file' ? 'ul' : 'link', 'data-id="' + p.id + '"') : '<button class="btn sm" disabled>Not available yet</button>') + '</article>';
    return C.head('School sync', 'Import subjects, grades, assignments, schedules and teachers from your school’s official systems. Anything a system doesn’t share stays open for you to fill in.') +
      (conns.length ? '<div class="col gap16" style="margin-bottom:26px">' + conns.map(card).join('') + '</div>' : '<div class="card flat" style="margin-bottom:22px;display:flex;gap:12px;align-items:flex-start">' + ic('info') + '<p class="small">No school systems connected yet. Pick a source below — you’ll see a preview of every subject before anything changes.</p></div>') +
      '<h2 style="margin-bottom:12px">Works now</h2><div class="pgrid">' + ready.map(pcard).join('') + '</div>' +
      '<h2 style="margin:26px 0 6px">Live connections</h2><p class="muted small" style="margin-bottom:12px">Direct API sync uses the same adapter and turns on once a connector for the system is available in Claude.</p><div class="pgrid">' + later.map(pcard).join('') + '</div>' +
      '<details class="card" style="margin-top:22px"><summary style="cursor:pointer;font-weight:600">How the integration layer works</summary><div class="md" style="padding:10px 0 0">' + md('Every school system is an **adapter** that turns its official export or API into one shared format. The sync engine never knows which system it is talking to, so adding a new one means writing one adapter — nothing else changes.\n\n```\nProviders.register({\n  id, name, kind: "file" | "connector" | "sandbox",\n  provides: ["teacher", "grades", ...],\n  available: () => boolean,\n  async read(input) -> SchoolData\n})\n\nSchoolData = { institution?, term?, courses: [{\n  extId, name, code?, teacher?, email?, room?, credits?,\n  schedule?, grades?, attendance?, assignments?, exams? }] }\n```\n\n- A field the system leaves out is **not provided**, never “empty”. Those fields stay editable in the subject workspace.\n- Fields the system *does* provide are marked **From school** and locked, so the next sync can’t clash with a manual edit.\n- Courses match existing subjects by link, then course code, then name — no duplicates.\n- Your own additions (checklists, priorities, notes, flashcards, focus time) are never overwritten.\n- Disconnecting lets you keep everything as your own data or remove what was imported.') + '</div></details>';
  }
};
A.openSubjectFrom = el => { UI.subjectId = el.dataset.id; go('subjects'); };
async function runProvider(p, conn) {
  let input = null;
  if (p.kind === 'file') { input = await pickFiles(p.accept, p.multiple); if (!input.length) return; }
  const t = setTimeout(() => toast('Reading ' + p.name + '…', '', 'refresh', 1500), 300);
  try { const data = await p.read(input); clearTimeout(t); if (!data || !Array.isArray(data.courses)) throw new Error('The provider returned no courses.'); previewImport(p, data, conn); }
  catch (e) { clearTimeout(t); modal('Couldn’t import', '<p class="muted"></p>', '<button class="btn pri" data-act="closeModal">OK</button>').querySelector('p').textContent = (e && e.message) || String(e); }
}
A.integConnect = el => { const p = Providers.get(el.dataset.id); if (p && p.available()) runProvider(p, null); };
A.integSync = el => { const c = connOf(el.dataset.id); const p = c && Providers.get(c.provider); if (p) runProvider(p, c); };
function previewImport(p, data, conn) {
  const plan = buildPlan(data, conn); UI.importCtx = { p, data, conn, plan };
  const opts = cur => [['new', 'Create new subject']].concat(S.subjects.map(s => [s.id, 'Merge into ' + s.name])).concat([['skip', 'Skip this course']]);
  const allMissing = FIELDS.filter(f => plan.every(x => x.missing.includes(f)));
  const body = '<div class="col" style="gap:14px">' +
    '<div class="row wrap gap6">' + (data.institution ? '<span class="badge">' + ic('school', 'sm') + esc(data.institution) + '</span>' : '') + (data.term ? '<span class="badge">' + ic('cal', 'sm') + esc((data.term.name ? data.term.name + ' · ' : '') + D.fmt(data.term.start) + ' – ' + D.fmt(data.term.end)) + '</span>' : '') + (data.student && data.student.name ? '<span class="badge">' + ic('user', 'sm') + esc(data.student.name) + '</span>' : '') + '<span class="badge acc">' + plural(plan.length, 'course') + '</span></div>' +
    (data.notes || []).map(n => '<p class="small muted">' + ic('info', 'sm') + ' ' + esc(n) + '</p>').join('') +
    (plan.length ? '<div class="list">' + plan.map((x, i) => '<div class="li" style="align-items:flex-start;flex-wrap:wrap"><div class="sp" style="min-width:200px"><div class="t">' + esc(x.c.name) + (x.c.code ? ' <span class="faint small">' + esc(x.c.code) + '</span>' : '') + '</div><div class="s">' + [x.c.teacher, x.c.schedule ? plural(x.c.schedule.length, 'class time') : '', x.c.assignments ? plural(x.c.assignments.length, 'assignment') : '', x.c.grades ? plural(x.c.grades.length, 'grade') : '', x.c.exams && x.c.exams.length ? plural(x.c.exams.length, 'exam') : ''].filter(Boolean).map(esc).join(' · ') + '</div><div class="faint tiny" style="margin-top:4px">Not provided: ' + (x.missing.map(f => FIELD_LABEL[f]).join(', ') || 'nothing') + '</div></div>' + C.select('t' + i, opts(x.target), x.target, 'data-ch="importTarget" data-i="' + i + '" style="width:auto;max-width:230px" aria-label="Import target"') + '</div>').join('') + '</div>' : C.empty('school', 'No courses found', 'Assignments and exams without a course will still be added.')) +
    (allMissing.length ? '<div class="card flat" style="background:var(--panel2)"><b class="small">Not available from this source</b><p class="small muted" style="margin-top:4px">' + allMissing.map(f => FIELD_LABEL[f]).join(', ') + ' — these stay editable in each subject so you can fill them in yourself.</p></div>' : '') + '</div>';
  modal((conn ? 'Update ' : 'Import from ') + p.name, body, '<span class="faint small sp">Nothing changes until you import.</span><button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" data-act="importGo">' + ic('check', 'sm') + (conn ? 'Update' : 'Import') + '</button>', { wide: true, nofocus: true });
}
A.importTarget = el => { UI.importCtx.plan[+el.dataset.i].target = el.value; };
A.importGo = () => {
  const { p, data, conn: c0, plan } = UI.importCtx;
  const conn = c0 || { id: 'c' + uid(), provider: p.id, label: data.institution ? data.institution + ' · ' + p.name : p.name, connectedAt: Date.now(), dismissed: [] };
  if (!c0) integ().connections.push(conn);
  const st = Undo.suspend(() => applySchoolData(conn, data, plan)); closeModal();
  toast((c0 ? 'Updated from ' : 'Imported from ') + p.name, [plural(st.created, 'new subject'), plural(st.updated, 'updated'), plural(st.tasksNew + st.tasksUpd, 'assignment'), plural(st.grades, 'grade')].join(' · '), 'school', 6000);
  if (route !== 'integrations') go('integrations'); else rerender();
};
A.integDisconnect = el => {
  const c = connOf(el.dataset.id);
  const m = modal('Disconnect ' + c.label + '?', '<p class="muted">Syncing stops either way. Choose what happens to the data it imported.</p>', '<button class="btn" data-act="closeModal">Cancel</button><span class="sp"></span><button class="btn danger" id="dcRemove">' + ic('trash', 'sm') + 'Remove imported data</button><button class="btn pri" id="dcKeep">Keep as my own data</button>');
  m.querySelector('#dcKeep').onclick = () => { Undo.suspend(() => disconnect(c, false)); closeModal(); toast('Disconnected', 'Everything it imported is now yours to edit.', 'link'); rerender(); };
  m.querySelector('#dcRemove').onclick = () => { Undo.suspend(() => disconnect(c, true)); closeModal(); toast('Disconnected', 'Imported subjects, open assignments, exams and grades were removed.', 'link'); rerender(); };
};
