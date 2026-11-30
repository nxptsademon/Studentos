/* Flashcards: decks, card editor (text, LaTeX, images, audio), six study modes, SM-2 spaced repetition, statistics */
'use strict';
const MODES = [['spaced', 'Spaced repetition', 'brain', 'Due cards, graded Again / Hard / Good / Easy'], ['normal', 'Normal', 'layers', 'Flip through every card'], ['mc', 'Multiple choice', 'list', 'Pick the right answer from four'], ['written', 'Written answer', 'pen', 'Type the answer, checked for typos'], ['quiz', 'Quiz', 'target', 'Mixed questions with a final score'], ['timed', 'Timed', 'timer', '10 seconds per card, beat the clock']];
function deckStats(d) {
  const h = d.cards.flatMap(c => c.history || []); const ok = h.filter(x => x.ok).length;
  const recent = d.cards.filter(c => (c.history || []).length).map(c => c.history[c.history.length - 1]);
  const cardAcc = c => { const hh = c.history || []; return hh.length ? hh.filter(x => x.ok).length / hh.length : 1; };
  return { acc: pct(ok, h.length), reviews: h.length, retention: pct(recent.filter(x => x.ok).length, recent.length), due: d.cards.filter(c => c.due <= D.today()).length, mastered: d.cards.filter(c => c.interval >= 21).length, hard: d.cards.filter(c => c.ease < 2.1 || cardAcc(c) < .6), learning: d.cards.filter(c => c.interval < 21 && c.reps > 0).length, fresh: d.cards.filter(c => !c.reps).length };
}
function cardFace(text, img, audio) { return md(text) + (safeUrl(img) ? '<img alt="" src="' + esc(safeUrl(img)) + '">' : '') + (safeUrl(audio) ? '<button class="btn sm" data-act="playAudio" data-src="' + esc(safeUrl(audio)) + '">' + ic('vol', 'sm') + 'Play audio</button>' : ''); }
V.flashcards = {
  title: 'Flashcards',
  render() {
    if (UI.studying) return this.study();
    const d = UI.deckId && S.decks.find(x => x.id === UI.deckId); if (d) return this.deck(d);
    const all = S.decks.flatMap(x => x.cards); const due = all.filter(c => c.due <= D.today()).length;
    const cats = Array.from(new Set(S.decks.map(x => x.category))).filter(Boolean);
    const cf = UI.deckCat || '';
    return C.head('Flashcards', S.decks.length + ' decks · ' + all.length + ' cards · ' + due + ' due today · ' + Stats.weekCards() + ' reviewed this week', (due ? C.btn('Review all due', 'studyAllDue', 'acc', 'brain') : '') + C.btn('New deck', 'newDeck', 'pri', 'plus')) +
      (cats.length > 1 ? '<div class="toolbar">' + C.seg([['', 'All']].concat(cats.map(c => [c, c])), cf, 'deckCat') + '</div>' : '') +
      '<div class="deck-grid">' + S.decks.filter(x => !cf || x.category === cf).map(x => { const st = deckStats(x); return '<article class="card deck" data-act="openDeck" data-id="' + x.id + '"><div class="row sb"><span class="badge" style="color:' + x.color + ';border-color:' + x.color + '55;background:' + x.color + '14">' + esc(x.category || 'Deck') + '</span>' + (st.due ? '<span class="badge acc">' + st.due + ' due</span>' : '<span class="badge ok">Up to date</span>') + '</div><div><h3>' + esc(x.name) + '</h3><div class="faint small" style="margin-top:2px">' + esc(subjName(x.subject)) + ' · ' + plural(x.cards.length, 'card') + '</div></div>' + '<div class="bar" style="display:flex"><i style="width:' + pct(st.mastered, x.cards.length) + '%;--c:var(--ok)"></i><i style="width:' + pct(st.learning, x.cards.length) + '%;--c:var(--acc);border-radius:0"></i></div><div class="row sb tiny faint"><span>' + st.mastered + ' mastered · ' + st.learning + ' learning · ' + st.fresh + ' new</span><span class="mono">' + st.acc + '%</span></div></article>'; }).join('') + '</div>' +
      '<div class="grid" style="margin-top:22px"><div class="c8">' + C.card('Review history', 'chart', Chart.bars(Array.from({ length: 21 }, (_, i) => { const d0 = D.add(D.today(), i - 20); return { l: i % 5 === 0 || i === 20 ? D.fmt(d0, { month: 'numeric', day: 'numeric' }) : '', v: (S.meta.reviews || {})[d0] || 0, hl: i === 20, tip: ((S.meta.reviews || {})[d0] || 0) + ' cards' }; }), { h: 130, unit: ' cards' })) + '</div><div class="c4">' + C.card('Difficult cards', 'flag', (() => { const hard = S.decks.flatMap(x => deckStats(x).hard.map(c => ({ c, x }))).slice(0, 6); return hard.length ? '<div class="list">' + hard.map(({ c, x }) => '<div class="li click" data-act="openDeck" data-id="' + x.id + '"><div class="sp" style="min-width:0"><div class="t trunc">' + inlineMd(esc(c.front)) + '</div><div class="s">' + esc(x.name) + '</div></div></div>').join('') + '</div>' : '<p class="muted small">No trouble spots — nice.</p>'; })()) + '</div></div>';
  },
  deck(d) {
    const st = deckStats(d);
    return '<div class="row" style="margin-bottom:14px"><button class="btn ghost sm" data-act="closeDeck">' + ic('left', 'sm') + 'All decks</button></div>' +
      C.head(esc(d.name), esc(subjName(d.subject)) + ' · ' + esc(d.category || '') + ' · ' + plural(d.cards.length, 'card'), C.btn('Edit deck', 'editDeck', '', 'edit', 'data-id="' + d.id + '"') + C.btn('Add card', 'addCard', 'pri', 'plus', 'data-id="' + d.id + '"')) +
      '<div class="grid"><div class="c8 col" style="gap:16px">' + C.card('Study', 'play', '<div class="widget-menu" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">' + MODES.map(([k, l, i, s]) => '<button class="btn" style="justify-content:flex-start;min-height:64px;text-align:left;white-space:normal" data-act="startStudy" data-id="' + d.id + '" data-mode="' + k + '"' + (d.cards.length < (k === 'mc' || k === 'quiz' || k === 'timed' ? 2 : 1) ? ' disabled' : '') + '>' + ic(i) + '<span><b>' + l + (k === 'spaced' && st.due ? ' · ' + st.due + ' due' : '') + '</b><br><span class="faint small" style="font-weight:400">' + s + '</span></span></button>').join('') + '</div>') +
      C.card('Cards', 'layers', d.cards.length ? '<div class="list">' + d.cards.map(c => '<div class="li"><div class="sp" style="min-width:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;cursor:pointer" data-act="editCard" data-deck="' + d.id + '" data-id="' + c.id + '"><div class="small trunc"><b>' + inlineMd(esc(c.front)) + '</b></div><div class="small muted trunc">' + inlineMd(esc(c.back)) + '</div></div>' + (c.img ? ic('img', 'sm') : '') + (c.audio ? ic('vol', 'sm') : '') + '<span class="tag">' + (c.interval >= 21 ? 'Mastered' : c.reps ? 'Due ' + D.rel(c.due) : 'New') + '</span></div>').join('') + '</div>' : C.empty('layers', 'No cards yet', 'Add cards, or generate them from a note with the AI assistant.', C.btn('Add card', 'addCard', 'sm', 'plus', 'data-id="' + d.id + '"'))) +
      '</div><div class="c4 col" style="gap:16px">' + C.card('Statistics', 'chart', '<div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:14px"><div class="kpi"><span class="v">' + st.acc + '%</span><span class="l">Accuracy</span></div><div class="kpi"><span class="v">' + st.retention + '%</span><span class="l">Retention</span></div><div class="kpi"><span class="v">' + st.mastered + '</span><span class="l">Mastered</span></div><div class="kpi"><span class="v">' + st.reviews + '</span><span class="l">Reviews</span></div></div>' + '<div class="hr"></div>' + Chart.donut([{ l: 'Mastered', v: st.mastered, c: 'var(--ok)' }, { l: 'Learning', v: st.learning, c: 'var(--acc)' }, { l: 'New', v: st.fresh, c: 'var(--ink3)' }], d.cards.length)) +
      C.card('Difficult cards', 'flag', st.hard.length ? '<div class="list">' + st.hard.map(c => '<div class="li click" data-act="editCard" data-deck="' + d.id + '" data-id="' + c.id + '"><span class="t trunc sp">' + inlineMd(esc(c.front)) + '</span><span class="faint tiny mono">ease ' + c.ease.toFixed(1) + '</span></div>').join('') + '</div>' : '<p class="muted small">None right now.</p>') + '</div></div>';
  },
  study() {
    const s = UI.study, d = S.decks.find(x => x.id === s.deck) || { name: 'All due cards' };
    const total = s.queue.length;
    if (s.i >= total) {
      const sc = pct(s.right, s.right + s.wrong);
      return '<div class="fc-stage" style="padding-top:40px"><div class="ring" style="width:180px"><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="54" fill="none" stroke-width="6"/><circle class="prg" cx="60" cy="60" r="54" fill="none" stroke-width="6" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="' + (1 - sc / 100) + '"/></svg><div class="ctr"><span class="big" style="font-size:40px">' + sc + '%</span></div></div><h1>Session complete</h1><p class="muted">' + plural(s.right + s.wrong, 'card') + ' reviewed · ' + s.right + ' right · ' + s.wrong + ' to practise · +' + (s.right + s.wrong) * 2 + ' XP</p><div class="row">' + C.btn('Study again', 'startStudy', '', 'refresh', 'data-id="' + s.deck + '" data-mode="' + s.mode + '"') + C.btn('Done', 'endStudy', 'pri') + '</div></div>';
    }
    const c = s.cards[s.queue[s.i]]; const mode = s.mode === 'quiz' ? (s.i % 2 ? 'written' : 'mc') : s.mode === 'timed' ? 'mc' : s.mode;
    let controls = '';
    if (mode === 'spaced') controls = s.flipped ? '<div class="grade-btns">' + [['Again', '1', '< 1 day'], ['Hard', '2', ''], ['Good', '3', ''], ['Easy', '4', '']].map(([l, k, h], i) => '<button class="btn" data-act="grade" data-q="' + k + '"><span>' + l + '</span><small>' + (h || previewIv(c, +k)) + ' · ' + k + '</small></button>').join('') + '</div>' : '<button class="btn pri" style="min-width:200px" data-act="flip">Show answer <kbd style="margin-left:6px">Space</kbd></button>';
    else if (mode === 'normal') controls = '<div class="row">' + C.btn('Previous', 'studyPrev', '', 'left') + (s.flipped ? C.btn('Still learning', 'normalMark', '', 'x', 'data-ok="0"') + C.btn('Got it', 'normalMark', 'acc', 'check', 'data-ok="1"') : C.btn('Flip', 'flip', 'pri')) + C.btn('Skip', 'studyNext', '', 'right') + '</div>';
    else if (mode === 'mc') { const opts = s.opts || (s.opts = mcOptions(s, c)); controls = '<div class="opts">' + opts.map((o, i) => '<button class="opt ' + (s.picked != null ? (o.id === c.id ? 'ok' : i === s.picked ? 'no' : '') : '') + '" data-act="pick" data-i="' + i + '" ' + (s.picked != null ? 'disabled' : '') + '><span class="faint mono tiny">' + (i + 1) + '</span>&nbsp; ' + md(o.back).replace(/^<p>|<\/p>$/g, '') + '</button>').join('') + '</div>' + (s.picked != null ? C.btn('Next', 'studyNext', 'pri', 'arrow') : ''); }
    else if (mode === 'written') controls = s.flipped ? '<div class="col" style="align-items:center"><span class="badge ' + (s.lastOk ? 'ok' : 'bad') + '">' + (s.lastOk ? 'Correct' : 'Not quite') + '</span>' + (!s.lastOk ? '<button class="btn ghost sm" data-act="overrideOk">I was right</button>' : '') + C.btn('Next', 'studyNext', 'pri', 'arrow') + '</div>' : '<form data-form="checkWritten" class="row" style="width:min(640px,100%)"><input class="in" name="ans" placeholder="Type your answer…" autocomplete="off" autofocus style="flex:1"><button class="btn pri" type="submit">Check</button></form>';
    return '<div class="row sb" style="margin-bottom:10px"><button class="btn ghost sm" data-act="endStudy">' + ic('x', 'sm') + 'End session</button><span class="muted small">' + esc(d.name) + ' · ' + MODES.find(m => m[0] === s.mode)[1] + '</span><span class="mono small">' + (s.i + 1) + ' / ' + total + '</span></div>' + C.bar((s.i) / total * 100) +
      (s.mode === 'timed' ? '<div style="margin-top:8px">' + '<div class="bar thin"><i id="tbar" style="width:100%;--c:var(--warn)"></i></div></div>' : '') +
      '<div class="fc-stage"><div class="fc ' + (s.flipped ? 'flip' : '') + '" data-act="' + (mode === 'spaced' || mode === 'normal' ? 'flip' : '') + '" role="button" aria-label="Flashcard, click to flip"><div class="fc-in"><div class="fc-face"><span class="lab">Question</span>' + cardFace(c.front, c.img, c.audio) + '</div><div class="fc-face back"><span class="lab">Answer</span>' + cardFace(c.back) + '</div></div></div>' + controls + '<p class="faint tiny">' + (mode === 'spaced' ? 'Space to flip · 1–4 to grade' : mode === 'mc' ? 'Press 1–4 to answer' : mode === 'normal' ? 'Space to flip · ← → to move' : 'Enter to check') + '</p></div>';
  },
  mount(v) { typeset(v); const s = UI.study; clearInterval(UI._tt); if (UI.studying && s && s.mode === 'timed' && s.picked == null && s.i < s.queue.length) { const t0 = Date.now(), L = 10000; UI._tt = setInterval(() => { const b = $('#tbar'); const r = 1 - (Date.now() - t0) / L; if (b) b.style.width = Math.max(0, r * 100) + '%'; if (r <= 0) { clearInterval(UI._tt); pickAnswer(-1); } }, 100); } const w = $('[name=ans]', v); w && w.focus(); },
  key(e) {
    const s = UI.study; if (!s || s.i >= s.queue.length) return false; const mode = s.mode === 'quiz' ? (s.i % 2 ? 'written' : 'mc') : s.mode === 'timed' ? 'mc' : s.mode;
    if (e.key === ' ' && (mode === 'spaced' || mode === 'normal')) { e.preventDefault(); if (!s.flipped) A.flip(); return true; }
    if (/^[1-4]$/.test(e.key)) { if (mode === 'spaced' && s.flipped) { A.grade({ dataset: { q: e.key } }); return true; } if (mode === 'mc' && s.picked == null) { pickAnswer(+e.key - 1); return true; } }
    if (mode === 'normal' && e.key === 'ArrowRight') { A.studyNext(); return true; } if (mode === 'normal' && e.key === 'ArrowLeft') { A.studyPrev(); return true; }
    if (e.key === 'Enter' && (s.picked != null || (mode === 'written' && s.flipped))) { A.studyNext(); return true; }
    return false;
  }
};
function previewIv(c, q) { const r = sm2({ ...c }, q); return r.interval === 1 ? '1 day' : r.interval + ' days'; }
function sm2(c, q) { // q: 1 again, 2 hard, 3 good, 4 easy  → SM-2 quality 1,3,4,5
  const Q = [0, 1, 3, 4, 5][q];
  if (Q < 3) { c.reps = 0; c.interval = 1; c.due = D.today(); }
  else { c.reps = (c.reps || 0) + 1; c.interval = c.reps === 1 ? 1 : c.reps === 2 ? (Q === 5 ? 4 : 3) : Math.round(c.interval * (Q === 3 ? 1.2 : c.ease) * (Q === 5 ? 1.3 : 1)); c.due = D.add(D.today(), c.interval); }
  c.ease = Math.max(1.3, (c.ease || 2.5) + (0.1 - (5 - Q) * (0.08 + (5 - Q) * 0.02))); return c;
}
function record(c, ok) { c.history = (c.history || []).concat({ t: Date.now(), ok }).slice(-20); const r = S.meta.reviews = S.meta.reviews || {}; r[D.today()] = (r[D.today()] || 0) + 1; UI.study[ok ? 'right' : 'wrong']++; }
function saveStudy() { Store.save('decks', 'meta'); }
function mcOptions(s, c) { const pool = s.all.filter(x => x.id !== c.id && x.back !== c.back); const pick = []; while (pick.length < Math.min(3, pool.length)) { const x = pool[Math.floor(Math.random() * pool.length)]; if (!pick.includes(x)) pick.push(x); } return pick.concat(c).sort(() => Math.random() - .5); }
function norm(s) { return String(s).toLowerCase().replace(/\$|\\[a-z]+|[{}^_]/g, '').replace(/[^\p{L}\p{N}\s.]/gu, ' ').replace(/\s+/g, ' ').trim(); }
function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
function similar(a, b) { a = norm(a); b = norm(b); if (!a) return false; if (a === b || b.includes(a) && a.length >= Math.min(4, b.length)) return true; return 1 - lev(a, b) / Math.max(a.length, b.length) >= .8; }
A.openDeck = el => { UI.deckId = el.dataset.id; rerender(); window.scrollTo(0, 0); };
A.closeDeck = () => { UI.deckId = null; rerender(); };
A.deckCat = el => { UI.deckCat = el.dataset.v; rerender(); };
A.startStudy = el => {
  const d = S.decks.find(x => x.id === el.dataset.id); const mode = el.dataset.mode; let cards = d.cards;
  if (mode === 'spaced') { cards = d.cards.filter(c => c.due <= D.today()); if (!cards.length) { cards = d.cards.slice().sort(by('due')).slice(0, 10); toast('Nothing due — studying ahead', 'Reviewing the 10 cards due soonest.', 'brain'); } }
  cards = cards.slice().sort(() => Math.random() - .5); if (mode === 'quiz' || mode === 'timed') cards = cards.slice(0, 10);
  UI.study = { deck: d.id, mode, cards, all: d.cards, queue: cards.map((_, i) => i), i: 0, flipped: false, right: 0, wrong: 0, picked: null, opts: null };
  UI.studying = true; rerender();
};
A.studyAllDue = () => { const cards = S.decks.flatMap(d => d.cards.filter(c => c.due <= D.today())); UI.study = { deck: '', mode: 'spaced', cards, all: S.decks.flatMap(d => d.cards), queue: cards.map((_, i) => i), i: 0, flipped: false, right: 0, wrong: 0, picked: null }; UI.studying = true; rerender(); };
A.endStudy = () => { clearInterval(UI._tt); UI.studying = false; UI.study = null; saveStudy(); rerender(); };
A.flip = () => { const s = UI.study; if (!s) return; s.flipped = !s.flipped; const f = $('.fc'); if (f) { f.classList.toggle('flip', s.flipped); } rerenderSoon(); };
const rerenderSoon = () => setTimeout(rerender, 280);
A.grade = el => { const s = UI.study, c = s.cards[s.queue[s.i]]; const q = +el.dataset.q; sm2(c, q); record(c, q > 1); if (q === 1) s.queue.push(s.queue[s.i]); s.i++; s.flipped = false; saveStudy(); rerender(); };
A.normalMark = el => { const s = UI.study, c = s.cards[s.queue[s.i]]; record(c, el.dataset.ok === '1'); s.i++; s.flipped = false; saveStudy(); rerender(); };
A.studyNext = () => { const s = UI.study; s.i++; s.flipped = false; s.picked = null; s.opts = null; s.lastOk = null; rerender(); };
A.studyPrev = () => { const s = UI.study; s.i = Math.max(0, s.i - 1); s.flipped = false; rerender(); };
A.pick = el => pickAnswer(+el.dataset.i);
function pickAnswer(i) { const s = UI.study; if (s.picked != null) return; clearInterval(UI._tt); const c = s.cards[s.queue[s.i]]; s.picked = i; const ok = i >= 0 && s.opts[i].id === c.id; record(c, ok); if (s.mode !== 'normal') sm2(c, ok ? 3 : 1); s.flipped = true; saveStudy(); if (!ok && i < 0) toast('Time’s up', '', 'timer', 1500); rerender(); }
A.checkWritten = form => { const s = UI.study, c = s.cards[s.queue[s.i]]; const ok = similar(formData(form).ans, c.back); s.lastOk = ok; record(c, ok); sm2(c, ok ? 3 : 1); s.flipped = true; saveStudy(); rerender(); };
A.overrideOk = () => { const s = UI.study, c = s.cards[s.queue[s.i]]; s.wrong--; s.right++; c.history[c.history.length - 1].ok = true; sm2(c, 3); s.lastOk = true; saveStudy(); rerender(); };
A.playAudio = (el, e) => { e.stopPropagation(); try { new Audio(el.dataset.src).play().catch(() => toast('Couldn’t play audio')); } catch (x) { } };
A.newDeck = () => editDeck(null);
A.editDeck = el => editDeck(S.decks.find(d => d.id === el.dataset.id));
function editDeck(d0) {
  const isNew = !d0; const d = d0 ? { ...d0 } : { id: uid(), name: '', subject: '', category: 'Concepts', color: COLORS[S.decks.length % COLORS.length], cards: [] };
  modal(isNew ? 'New deck' : 'Edit deck', '<form id="dform" data-form="saveDeck"><div class="fgrid">' + C.field('Deck name', C.input('name', d.name, 'text', 'required autofocus'), 'full') + C.field('Subject', C.select('subject', C.subjOpts(d.subject), d.subject)) + C.field('Category', C.input('category', d.category, 'text', 'list="deckcats"') + '<datalist id="deckcats">' + ['Concepts', 'Vocabulary', 'Formulas', 'Dates', 'Definitions'].map(x => '<option value="' + x + '">').join('') + '</datalist>') + C.field('Color', C.colors(d.color), 'full') + (isNew ? C.field('Paste cards (optional) — one per line as <code>front :: back</code>', '<textarea class="in" name="bulk" placeholder="Mitochondria :: Powerhouse of the cell"></textarea>', 'full') : '') + '</div></form>',
    (isNew ? '' : '<button class="btn danger" data-act="delDeck" data-id="' + d.id + '">' + ic('trash', 'sm') + 'Delete deck</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="dform">Save</button>');
  UI.editDeck = d;
}
const newCard = (front, back) => ({ id: uid(), front, back, ease: 2.5, interval: 0, reps: 0, due: D.today(), history: [], img: '' });
A.saveDeck = form => { const f = formData(form), d = UI.editDeck; Object.assign(d, { name: f.name, subject: f.subject, category: f.category, color: f.color }); if (f.bulk) f.bulk.split('\n').map(l => l.split('::')).filter(p => p.length >= 2 && p[0].trim()).forEach(p => d.cards.push(newCard(p[0].trim(), p.slice(1).join('::').trim()))); const i = S.decks.findIndex(x => x.id === d.id); if (i >= 0) S.decks[i] = d; else S.decks.push(d); Store.save('decks'); closeModal(); UI.deckId = d.id; if (route !== 'flashcards') go('flashcards'); else rerender(); };
A.delDeck = el => { confirmBox('Delete deck?', 'All cards in this deck will be deleted.', 'Delete', () => { S.decks = S.decks.filter(d => d.id !== el.dataset.id); UI.deckId = null; Store.save('decks'); closeModal(); rerender(); }); };
A.addCard = el => editCard(el.dataset.id, null);
A.editCard = el => editCard(el.dataset.deck, el.dataset.id);
function editCard(deckId, cardId) {
  const d = S.decks.find(x => x.id === deckId); const c0 = d.cards.find(c => c.id === cardId); const c = c0 ? { ...c0 } : newCard('', '');
  modal(c0 ? 'Edit card' : 'Add card', '<form id="cform" data-form="saveCard"><div class="fgrid">' + C.field('Front (question)', '<textarea class="in" name="front" required autofocus placeholder="Supports **markdown** and $LaTeX$">' + esc(c.front) + '</textarea>', 'full') + C.field('Back (answer)', '<textarea class="in" name="back" required>' + esc(c.back) + '</textarea>', 'full') + '<div class="full row wrap"><button type="button" class="btn sm" data-act="cardImg">' + ic('img', 'sm') + (c.img ? 'Replace image' : 'Add image') + '</button><button type="button" class="btn sm" data-act="cardAudio">' + ic('vol', 'sm') + (c.audio ? 'Replace audio' : 'Add audio') + '</button><span class="faint small" id="cardMedia">' + (c.img ? 'Image attached. ' : '') + (c.audio ? 'Audio attached.' : '') + '</span></div></div></form>',
    (c0 ? '<button class="btn danger" data-act="delCard">' + ic('trash', 'sm') + 'Delete</button><span class="sp"></span>' : '<span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button>' + (c0 ? '' : '<button class="btn" data-act="saveCardMore">Save & add another</button>') + '<button class="btn pri" type="submit" form="cform">Save</button>');
  UI.editCard = { d, c, isNew: !c0 };
}
A.cardImg = async () => { const [f] = await pickFiles('image/*', false); if (!f) return; const r = await storeFile(f, { ref: 'card' }); UI.editCard.c.img = r.url; $('#cardMedia').textContent = 'Image attached.'; };
A.cardAudio = async () => { const [f] = await pickFiles('audio/*', false); if (!f) return; const r = await storeFile(f, { ref: 'card' }); if (!r.url) return toast('Audio file too large', 'Smaller clips (under 180 KB) can be stored without file uploads.', 'vol'); UI.editCard.c.audio = r.url; $('#cardMedia').textContent = 'Audio attached.'; };
A.saveCard = (form, e, more) => { const { d, c, isNew } = UI.editCard; const f = formData(form || $('#cform')); if (!f.front.trim() || !f.back.trim()) return toast('Both sides need text'); c.front = f.front.trim(); c.back = f.back.trim(); const i = d.cards.findIndex(x => x.id === c.id); if (i >= 0) d.cards[i] = c; else d.cards.push(c); Store.save('decks'); closeModal(); if (more) editCard(d.id, null); rerender(); };
A.saveCardMore = () => A.saveCard(null, null, true);
A.delCard = () => { const { d, c } = UI.editCard; d.cards = d.cards.filter(x => x.id !== c.id); Store.save('decks'); closeModal(); rerender(); };
