/* AI assistant: chat with Claude (when the page runs inside Claude), with tools that create tasks, flashcards, study blocks and notes */
'use strict';
const AI_ACTIONS = [
  ['Summarize a note', 'list', 'pickNoteFor', 'summarize'], ['Generate flashcards', 'layers', 'pickNoteFor', 'cards'], ['Create a quiz', 'target', 'pickNoteFor', 'quiz'],
  ['Explain a topic', 'bulb', 'aiPrompt', 'Explain the ratio test for series like I’m seeing it for the first time, with one worked example.'],
  ['Plan my week', 'planner', 'aiPrompt', 'Create a realistic study schedule for this week around my classes, with time for each task that is due and my upcoming exams. Add the blocks to my planner.'],
  ['Revision plan', 'flag', 'aiPrompt', 'Make a revision plan for my next exam, day by day until the exam date.'],
  ['Boost my productivity', 'zap', 'aiPrompt', 'Look at my study data and give me three specific changes that would make me more productive this week.']
];
function aiContext() {
  const today = D.today();
  const lines = ['Today is ' + D.long(today) + ' (' + today + '). Student: ' + S.profile.name + ', ' + S.profile.major + ', ' + S.profile.school + '.'];
  lines.push('Subjects: ' + S.subjects.map(s => s.name + ' (' + s.code + ', grade ' + Stats.grade(s).toFixed(0) + '%, target ' + s.target + '%, classes ' + s.schedule.map(c => DAYS[c.day] + ' ' + c.start + '-' + c.end).join(', ') + ')').join('; '));
  lines.push('Open tasks: ' + S.tasks.filter(t => !t.archived && t.status !== 'done').slice(0, 20).map(t => t.title + ' [' + subjName(t.subject) + ', due ' + (t.due || 'none') + (t.time ? ' ' + t.time : '') + ', ~' + t.estimate + 'min, ' + t.priority + ', ' + taskProgress(t) + '% done]').join('; '));
  lines.push('Upcoming exams/events: ' + S.events.filter(e => e.date >= today).sort(by('date')).slice(0, 8).map(e => e.title + ' on ' + e.date + ' ' + (e.start || '')).join('; '));
  lines.push('Existing study blocks this week: ' + S.blocks.filter(b => b.date >= D.monday(today) && b.date <= D.add(D.monday(today), 6)).map(b => b.date + ' ' + b.start + '-' + b.end + ' ' + b.title).join('; '));
  lines.push('Focus: ' + Stats.weekFocusH().toFixed(1) + 'h this week, ' + Stats.streak() + '-day streak, ' + Math.round(Stats.totalHours()) + 'h total.');
  return lines.join('\n');
}
const AI_SYSTEM = 'You are the study coach inside StudentOS, a productivity app for students. Be warm, concise and concrete. Use Markdown (short headings, bullets, tables when useful) and LaTeX in $...$ for maths. When the student asks you to create tasks, flashcards, study blocks or notes, call the matching tool so it is saved in the app, then briefly say what you added. Schedule study blocks only in free time between 07:00 and 22:30, never overlapping the listed classes or existing blocks.';
const subjByName = n => { if (!n) return ''; const l = String(n).toLowerCase(); const s = S.subjects.find(x => x.name.toLowerCase() === l || x.code.toLowerCase() === l) || S.subjects.find(x => l.includes(x.name.toLowerCase()) || x.name.toLowerCase().includes(l)); return s ? s.id : ''; };
const AI_TOOLS = () => [
  { name: 'add_tasks', description: 'Add tasks to the student’s task list.', inputSchema: { type: 'object', properties: { tasks: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD' }, time: { type: 'string', description: 'HH:MM' }, subject: { type: 'string' }, estimate_minutes: { type: 'number' }, priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] }, description: { type: 'string' } }, required: ['title'] } } }, required: ['tasks'] },
    execute({ tasks }) { (tasks || []).slice(0, 20).forEach(t => S.tasks.unshift({ id: uid(), title: String(t.title).slice(0, 200), description: String(t.description || ''), due: /^\d{4}-\d\d-\d\d$/.test(t.due) ? t.due : '', time: /^\d\d:\d\d$/.test(t.time) ? t.time : '', priority: ['low', 'medium', 'high', 'urgent'].includes(t.priority) ? t.priority : 'medium', difficulty: 'medium', subject: subjByName(t.subject), category: 'Assignment', estimate: +t.estimate_minutes || 60, repeat: 'none', tags: ['ai'], attachments: [], progress: 0, checklist: [], subtasks: [], status: 'todo', archived: false, created: D.today(), color: '' })); Store.save('tasks'); return { added: (tasks || []).length }; } },
  { name: 'add_flashcards', description: 'Create a flashcard deck (or add to an existing deck with the same name).', inputSchema: { type: 'object', properties: { deck_name: { type: 'string' }, subject: { type: 'string' }, cards: { type: 'array', items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' } }, required: ['front', 'back'] } } }, required: ['deck_name', 'cards'] },
    execute({ deck_name, subject, cards }) { let d = S.decks.find(x => x.name.toLowerCase() === String(deck_name).toLowerCase()); if (!d) { d = { id: uid(), name: String(deck_name).slice(0, 80), subject: subjByName(subject), category: 'AI generated', color: COLORS[S.decks.length % COLORS.length], cards: [] }; S.decks.push(d); } (cards || []).slice(0, 60).forEach(c => d.cards.push(newCard(String(c.front), String(c.back)))); Store.save('decks'); UI.lastDeck = d.id; return { deck: d.name, added: (cards || []).length }; } },
  { name: 'add_study_blocks', description: 'Add time blocks to the student’s planner.', inputSchema: { type: 'object', properties: { blocks: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' }, start: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM' }, subject: { type: 'string' } }, required: ['title', 'date', 'start', 'end'] } } }, required: ['blocks'] },
    execute({ blocks }) { let n = 0; (blocks || []).slice(0, 40).forEach(b => { if (/^\d{4}-\d\d-\d\d$/.test(b.date) && /^\d\d:\d\d$/.test(b.start) && /^\d\d:\d\d$/.test(b.end) && b.end > b.start) { S.blocks.push({ id: uid(), title: String(b.title).slice(0, 120), date: b.date, start: b.start, end: b.end, subject: subjByName(b.subject), done: false, auto: true }); n++; } }); Store.save('blocks'); return { added: n }; } },
  { name: 'save_note', description: 'Save a Markdown note for the student.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, body: { type: 'string' }, subject: { type: 'string' } }, required: ['title', 'body'] },
    execute({ title, body, subject }) { const n = { id: uid(), title: String(title).slice(0, 120), body: String(body), folder: '', subject: subjByName(subject), tags: ['ai'], pinned: false, fav: false, updated: Date.now(), attachments: [] }; S.notes.unshift(n); Store.save('notes'); return { saved: n.title }; } }
];
function curChat() { if (!S.chats.length || !S.chats.find(c => c.id === UI.chatId)) { if (!S.chats.length) S.chats.unshift({ id: uid(), title: 'New chat', msgs: [], t: Date.now() }); UI.chatId = S.chats[0].id; } return S.chats.find(c => c.id === UI.chatId); }
V.assistant = {
  title: 'AI Assistant',
  render() {
    const chat = curChat(); const ok = !!CAP.sample;
    const msgs = chat.msgs.length ? chat.msgs.map(m => '<div class="msg ' + (m.role === 'user' ? 'me' : 'bot') + '">' + (m.role === 'user' ? '' : '<span class="ava">' + ic('spark', 'sm') + '</span>') + '<div class="bub">' + (m.role === 'user' ? esc(m.content).replace(/\n/g, '<br>') : '<div class="md">' + md(m.content) + '</div>') + (m.actions ? '<div class="row wrap gap6" style="margin-top:8px">' + m.actions.map(a => '<span class="badge ok">' + ic('check', 'sm') + esc(a) + '</span>').join('') + '</div>' : '') + '</div></div>').join('') :
      '<div class="col" style="align-items:center;text-align:center;margin:auto;gap:14px;max-width:520px;padding:20px"><span class="logo" style="width:52px;height:52px;border-radius:16px;background:var(--acc);color:#fff">' + ic('spark', 'lg') + '</span><h2 style="font-size:22px">How can I help you study?</h2><p class="muted">I can see your subjects, tasks, exams and planner, and I can add tasks, flashcards, study blocks and notes for you.</p><div class="chips" style="justify-content:center">' + AI_ACTIONS.map(([l, i, a, v]) => '<button class="chipbtn" data-act="' + a + '" data-v="' + esc(v) + '">' + ic(i, 'sm') + l + '</button>').join('') + '</div></div>';
    return C.head('AI Assistant', ok ? 'Powered by Claude · knows your schedule and coursework' : 'Offline helpers active — open StudentOS inside Claude for the full assistant', C.btn('New chat', 'newChat', '', 'plus')) +
      (ok ? '' : '<div class="card flat" style="margin-bottom:16px;display:flex;gap:12px;align-items:flex-start;border-color:var(--acc-line);background:var(--acc-soft)">' + ic('info') + '<p class="small">The AI assistant runs through Claude, which is only available when this page is opened from claude.ai. Here, the quick actions use built-in helpers: note summaries pull headings and key lines, flashcards come from “term — definition” lines, and “Plan my week” uses the smart scheduler.</p></div>') +
      '<div class="ai"><div class="chat"><div class="msgs" id="msgs">' + msgs + (UI.aiBusy ? '<div class="msg bot"><span class="ava">' + ic('spark', 'sm') + '</span><div class="bub" id="liveBub">' + (UI.aiLive ? '<div class="md">' + md(UI.aiLive) + '</div>' : '<span class="typing"><i></i><i></i><i></i></span>') + '</div></div>' : '') + '</div>' +
      '<form class="compose" data-form="aiSend"><textarea class="in" name="q" rows="1" placeholder="Ask anything — “quiz me on eigenvalues”, “plan Thursday”…" data-in="aiGrow" aria-label="Message">' + esc(UI.aiPrefill || '') + '</textarea>' + (UI.aiBusy ? '<button class="btn" type="button" data-act="aiStop">' + ic('x', 'sm') + 'Stop</button>' : '<button class="btn acc icon" type="submit" aria-label="Send">' + ic('send') + '</button>') + '</form></div>' +
      '<div class="col" style="gap:16px">' + C.card('Quick actions', 'zap', '<div class="col gap6">' + AI_ACTIONS.map(([l, i, a, v]) => '<button class="btn" style="justify-content:flex-start" data-act="' + a + '" data-v="' + esc(v) + '">' + ic(i, 'sm') + l + '</button>').join('') + '</div>') +
      C.card('Recent chats', 'list', '<div class="list">' + S.chats.slice(0, 8).map(c => '<div class="li click ' + (c.id === UI.chatId ? '' : '') + '" data-act="openChat" data-id="' + c.id + '" style="' + (c.id === UI.chatId ? 'background:var(--panel2)' : '') + '"><span class="t trunc sp">' + esc(c.title) + '</span>' + C.ibtn('trash', 'delChat', 'Delete chat', 'data-id="' + c.id + '"') + '</div>').join('') + '</div>') + '</div></div>';
  },
  mount(v) { UI.aiPrefill = ''; const m = $('#msgs', v); if (m) { m.scrollTop = m.scrollHeight; typeset(m); } const ta = $('[name=q]', v); if (ta && !UI.aiBusy) { ta.focus(); A.aiGrow(ta); } }
};
A.aiGrow = el => { el.style.height = 'auto'; el.style.height = Math.min(180, el.scrollHeight) + 'px'; };
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && e.target.name === 'q' && e.target.closest('.compose')) { e.preventDefault(); e.target.form.requestSubmit(); } });
A.newChat = () => { const c = { id: uid(), title: 'New chat', msgs: [], t: Date.now() }; S.chats.unshift(c); S.chats = S.chats.slice(0, 15); UI.chatId = c.id; Store.save('chats'); rerender(); };
A.openChat = el => { UI.chatId = el.dataset.id; rerender(); };
A.delChat = (el, e) => { e.stopPropagation(); S.chats = S.chats.filter(c => c.id !== el.dataset.id); Store.save('chats'); rerender(); };
A.aiPrompt = el => aiAsk(el.dataset.v);
A.aiSend = form => { const q = formData(form).q.trim(); if (q && !UI.aiBusy) aiAsk(q); };
A.aiStop = () => { UI.aiAbort && UI.aiAbort.abort(); };
A.pickNoteFor = el => {
  const kind = el.dataset.v; const label = { summarize: 'Summarize which note?', cards: 'Make flashcards from which note?', quiz: 'Quiz me on which note?' }[kind];
  modal(label, '<div class="list">' + S.notes.map(n => '<div class="li click" data-act="aiNote" data-k="' + kind + '" data-id="' + n.id + '">' + ic('note', 'sm') + '<div class="sp"><div class="t">' + esc(n.title || 'Untitled') + '</div><div class="s">' + esc(subjName(n.subject)) + '</div></div></div>').join('') + '</div>');
};
A.aiNote = el => { closeModal(); noteTask(el.dataset.k, S.notes.find(n => n.id === el.dataset.id)); };
A.aiSummarize = el => { closeModal(); noteTask('summarize', S.notes.find(n => n.id === el.dataset.id)); };
A.aiCards = el => { closeModal(); noteTask('cards', S.notes.find(n => n.id === el.dataset.id)); };
A.aiQuiz = el => { closeModal(); noteTask('quiz', S.notes.find(n => n.id === el.dataset.id)); };
A.aiExplain = el => { closeModal(); noteTask('explain', S.notes.find(n => n.id === el.dataset.id)); };
function noteTask(kind, n) {
  if (!n) return; UI.noteForAI = n;
  const ask = { summarize: 'Summarize my note “' + n.title + '” into 5–7 key points and a one-line takeaway.', cards: 'Generate 8–12 flashcards from my note “' + n.title + '” and save them as a deck with the add_flashcards tool.', quiz: 'Quiz me on my note “' + n.title + '”: 5 multiple-choice questions, answers at the end in a hidden-style “Answers” section.', explain: 'Explain the ideas in my note “' + n.title + '” more simply, with one concrete example.' }[kind];
  if (route !== 'assistant') go('assistant');
  setTimeout(() => aiAsk(ask, '\n\n---\nNote “' + n.title + '” (' + subjName(n.subject) + '):\n' + n.body.slice(0, 12000), kind), 30);
}
async function aiAsk(q, attach = '', kind = '') {
  const chat = curChat(); chat.msgs.push({ role: 'user', content: q }); if (chat.title === 'New chat') chat.title = q.slice(0, 48);
  chat.t = Date.now(); UI.aiBusy = true; UI.aiLive = ''; if (route !== 'assistant') go('assistant'); else rerender();
  const actions = []; let answer = '';
  try {
    if (CAP.sample) {
      const history = chat.msgs.slice(-12).map((m, i, arr) => ({ role: m.role, content: i === arr.length - 1 ? m.content + attach : m.content }));
      while (history.length > 1 && history[0].role !== 'user') history.shift();
      history[0] = { role: 'user', content: AI_SYSTEM + '\n\nStudent context:\n' + aiContext() + '\n\n---\n' + history[0].content };
      const ctrl = new AbortController(); UI.aiAbort = ctrl;
      const tools = AI_TOOLS().map(t => ({ ...t, execute: input => { const r = t.execute(input || {}); actions.push(t.name === 'add_tasks' ? 'Added ' + plural(r.added, 'task') : t.name === 'add_flashcards' ? 'Added ' + plural(r.added, 'card') + ' to ' + r.deck : t.name === 'add_study_blocks' ? 'Added ' + plural(r.added, 'study block') : 'Saved note'); return r; } }));
      const res = await CAP.sample(history, { signal: ctrl.signal, cache: false, tools, modelTier: 'default', onText: ({ text }) => { UI.aiLive = text; const b = $('#liveBub'); if (b) { b.innerHTML = '<div class="md">' + md(text) + '</div>'; const m = $('#msgs'); m && (m.scrollTop = m.scrollHeight); } } });
      answer = res.text || UI.aiLive;
    } else answer = offlineAnswer(q, kind, actions);
  } catch (err) {
    if (err && err.code === 'not_granted') { CAP.sample = null; answer = offlineAnswer(q, kind, actions); }
    else if (err && err.code === 'rate_limited') answer = 'I’m getting a lot of requests right now — try again in a minute.';
    else if (err && err.name === 'AbortError' || (err && err.code === 'aborted')) answer = (UI.aiLive || '') + '\n\n*Stopped.*';
    else answer = (err && err.text) || 'Sorry — I couldn’t reach Claude just now. ' + ((err && err.message) || '');
  }
  chat.msgs.push({ role: 'assistant', content: answer || '(no answer)', actions: actions.length ? actions : undefined });
  chat.msgs = chat.msgs.slice(-40); UI.aiBusy = false; UI.aiLive = '';
  Store.save('chats'); if (route === 'assistant') rerender();
  if (actions.length) toast('Assistant updated your workspace', actions.join(' · '), 'spark');
}
/* -------- offline helpers (no model) -------- */
function offlineAnswer(q, kind, actions) {
  const n = UI.noteForAI; const ql = q.toLowerCase();
  if ((kind === 'summarize' || kind === 'explain') && n) { const heads = n.body.split('\n').filter(l => /^#{1,3}\s/.test(l)).map(l => l.replace(/^#+\s/, '')); const keys = n.body.split('\n').filter(l => /\*\*|^>\s|^\d+\.\s/.test(l)).slice(0, 6).map(l => l.replace(/^>\s|^\d+\.\s|^[-*]\s/, '')); return '### Key points from “' + n.title + '”\n' + (heads.length ? '**Sections:** ' + heads.join(' → ') + '\n\n' : '') + keys.map(k => '- ' + k).join('\n') + '\n\n*Built-in summary from headings and highlighted lines. Open StudentOS in Claude for a written summary.*'; }
  if (kind === 'cards' && n) { const cards = []; n.body.split('\n').forEach(l => { const m = l.replace(/^\s*(\d+\.|[-*])\s*/, '').match(/^\*\*(.+?)\*\*\s*[—–:-]\s*(.+)$/) || l.replace(/^\s*(\d+\.|[-*])\s*/, '').match(/^([^:—–]{3,60})\s[—–]\s(.{3,})$/); if (m) cards.push({ front: m[1].replace(/\*\*/g, '').trim(), back: m[2].replace(/\*\*/g, '').trim() }); }); if (!cards.length) n.body.split('\n').filter(l => /^##+\s/.test(l)).forEach((h, i, arr) => { const start = n.body.indexOf(h) + h.length; const next = arr[i + 1] ? n.body.indexOf(arr[i + 1]) : n.body.length; const txt = n.body.slice(start, next).trim().split('\n').filter(Boolean)[0]; if (txt) cards.push({ front: h.replace(/^#+\s/, ''), back: txt }); }); if (!cards.length) return 'I couldn’t find “term — definition” lines or sections in that note. Add lines like `**Term** — definition` and try again.'; const r = AI_TOOLS()[1].execute({ deck_name: n.title, subject: subjName(n.subject), cards }); actions.push('Added ' + plural(r.added, 'card') + ' to ' + r.deck); return 'Created **' + plural(r.added, 'flashcard') + '** in the deck “' + r.deck + '”:\n\n' + cards.map(c => '- **' + c.front + '** — ' + c.back).join('\n'); }
  if (kind === 'quiz' && n) { const deck = S.decks.find(d => d.subject === n.subject); if (deck) { UI.deckId = deck.id; setTimeout(() => { go('flashcards'); A.startStudy({ dataset: { id: deck.id, mode: 'quiz' } }); }, 400); return 'Starting a quiz from your **' + deck.name + '** deck…'; } return 'No deck for this subject yet — generate flashcards first, then quiz yourself.'; }
  if (/plan|schedule|week/.test(ql)) { const p = smartSchedule(D.monday(D.today()), 7).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)); if (p.length) actions.push('Added ' + plural(p.length, 'study block')); return p.length ? '### This week’s plan\n| Day | Time | Block |\n|---|---|---|\n' + p.map(b => '| ' + D.wd(b.date) + ' | ' + D.t12(b.start) + '–' + D.t12(b.end) + ' | ' + b.title + ' |').join('\n') + '\n\nAdded to your Planner — drag to adjust.' : 'Every task due this week already has time blocked. 🎉'; }
  if (/revision|exam/.test(ql)) { const e = S.events.filter(x => x.type === 'exam' && x.date >= D.today()).sort(by('date'))[0]; if (!e) return 'No upcoming exams found.'; const n2 = Math.max(1, D.diff(e.date, D.today())); return '### Revision plan — ' + e.title + '\n' + Array.from({ length: Math.min(n2, 7) }, (_, i) => '- **' + D.wd(D.add(D.today(), i), 'long') + ':** ' + ['Review lecture notes & make a one-page summary', 'Flashcards: spaced repetition (20 min)', 'Practice problems — weakest topic', 'Timed past-paper section', 'Flashcards + redo missed problems', 'Full mock exam under time', 'Light review, sleep early'][Math.min(6, i + Math.max(0, 7 - n2))]).join('\n'); }
  const s = suggestions(); return '### Suggestions\n' + s.map(([, t, d]) => '- **' + t + '** — ' + d).join('\n');
}
