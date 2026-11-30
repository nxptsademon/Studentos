/* Reminders: by time/date, subject (before class), location (check-in), recurring and custom intervals */
'use strict';
const RTYPES = [['assignment', 'Assignment', 'tasks'], ['exam', 'Exam', 'flag'], ['homework', 'Homework', 'pen'], ['event', 'Event', 'cal'], ['study', 'Study session', 'timer']];
function reminderWhen(r) {
  if (r.trigger === 'subject') return (r.lead ? D.dur(r.lead) + ' before ' : 'At the start of ') + 'every ' + (subjName(r.subject)) + ' class';
  if (r.trigger === 'location') return 'When you check in at ' + (r.location || 'a place');
  const occ = nextOccurrence(r, D.today()); const rep = r.repeat === 'daily' ? ' · every day' : r.repeat === 'weekly' ? ' · every week' : r.repeat === 'custom' ? ' · every ' + plural(+r.interval || 1, 'day') : '';
  return (occ ? D.rel(occ) + ', ' + D.fmt(occ) : '') + ' at ' + D.t12(r.time) + (r.lead ? ' (' + D.dur(r.lead) + ' early)' : '') + rep;
}
V.reminders = {
  title: 'Reminders',
  render() {
    const f = UI.remFilter || 'all';
    const list = S.reminders.filter(r => f === 'all' || r.type === f).sort((a, b) => (b.active - a.active) || (nextOccurrence(a, D.today()) || 'z').localeCompare(nextOccurrence(b, D.today()) || 'z'));
    const locs = Array.from(new Set(S.reminders.filter(r => r.trigger === 'location' && r.active).map(r => r.location)));
    const upcoming = S.reminders.filter(r => r.active && r.trigger === 'time').map(r => ({ r, d: nextOccurrence(r, D.today()) })).filter(x => x.d && D.diff(x.d, D.today()) <= 7).sort((a, b) => (a.d + a.r.time).localeCompare(b.d + b.r.time));
    return C.head('Reminders', S.reminders.filter(r => r.active).length + ' active · notifications appear in StudentOS while it’s open', C.btn('Test notification', 'testNotify', '', 'bell') + C.btn('New reminder', 'newReminder', 'pri', 'plus')) +
      '<div class="grid"><div class="c8"><div class="toolbar">' + C.seg([['all', 'All']].concat(RTYPES.map(t => [t[0], t[1]])), f, 'remFilter') + '</div>' +
      (list.length ? '<div class="card" style="padding:6px 16px"><div class="list">' + list.map(r => { const t = RTYPES.find(x => x[0] === r.type) || RTYPES[3]; return '<div class="li" style="' + (r.active ? '' : 'opacity:.5') + '"><span class="btn icon sm" style="pointer-events:none;background:var(--panel2)">' + ic(r.trigger === 'location' ? 'mappin' : r.trigger === 'subject' ? 'book' : t[2], 'sm') + '</span><div class="sp" style="min-width:0;cursor:pointer" data-act="editReminder" data-id="' + r.id + '"><div class="t trunc">' + esc(r.title) + '</div><div class="s">' + esc(reminderWhen(r)) + '</div></div><span class="tag hide-m">' + t[1] + '</span>' + (r.subject ? C.subjBadge(r.subject) : '') + C.sw(r.active, 'remActive', 'data-id="' + r.id + '"', 'Active') + '</div>'; }).join('') + '</div></div>' : C.empty('bell', 'No reminders here', 'Create one for an exam, assignment or study session.', C.btn('New reminder', 'newReminder', 'sm', 'plus'))) +
      '</div><div class="c4 col" style="gap:16px">' +
      C.card('Next 7 days', 'clock', upcoming.length ? '<div class="list">' + upcoming.map(x => '<div class="li"><div class="sp" style="min-width:0"><div class="t trunc">' + esc(x.r.title) + '</div><div class="s">' + D.rel(x.d) + ' · ' + D.t12(x.r.time) + '</div></div></div>').join('') + '</div>' : '<p class="muted small">Nothing scheduled.</p>') +
      C.card('Location check-in', 'mappin', locs.length ? '<p class="muted small" style="margin-bottom:10px">Browsers in this view can’t read your location, so tap where you are to trigger its reminders.</p><div class="col gap6">' + locs.map(l => '<button class="btn" style="justify-content:flex-start" data-act="checkIn" data-loc="' + esc(l) + '">' + ic('mappin', 'sm') + 'I’m at ' + esc(l) + '</button>').join('') + '</div>' : '<p class="muted small">Add a location reminder to see check-in buttons here.</p>') +
      C.card('Notify me about', 'gear', '<div class="list">' + RTYPES.map(t => '<div class="li"><span class="sp small">' + t[1] + 's</span>' + C.sw(S.prefs.notify[t[0]] !== false, 'notifyType', 'data-k="' + t[0] + '"', t[1]) + '</div>').join('') + '</div>') +
      '</div></div>';
  }
};
A.remFilter = el => { UI.remFilter = el.dataset.v; rerender(); };
A.remActive = el => { const r = S.reminders.find(x => x.id === el.dataset.id); r.active = !r.active; Store.save('reminders'); rerender(); };
A.notifyType = el => { const k = el.dataset.k; S.prefs.notify[k] = S.prefs.notify[k] === false; el.classList.toggle('on', S.prefs.notify[k]); Store.save('prefs'); };
A.testNotify = () => { notify('Reminder test', 'This is how reminders look and sound.'); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { }); } catch (e) { } };
A.checkIn = el => { const loc = el.dataset.loc; const rs = S.reminders.filter(r => r.active && r.trigger === 'location' && r.location === loc); rs.forEach(r => notify(r.title, 'You’re at ' + loc)); };
A.newReminder = () => editReminder(null);
A.editReminder = el => editReminder(S.reminders.find(r => r.id === el.dataset.id));
function editReminder(r) {
  const isNew = !r; const d = r ? { ...r } : { id: uid(), title: '', type: 'assignment', trigger: 'time', date: D.today(), time: '18:00', repeat: 'none', interval: 2, subject: '', location: '', lead: 0, active: true, fired: '' };
  const m = modal(isNew ? 'New reminder' : 'Edit reminder', '<form id="rform" data-form="saveReminder"><div class="fgrid">' +
    C.field('What should we remind you about?', C.input('title', d.title, 'text', 'required placeholder="e.g. Submit lab report" autofocus'), 'full') +
    C.field('Type', C.select('type', RTYPES.map(t => [t[0], t[1]]), d.type)) +
    C.field('Remind me by', C.select('trigger', [['time', 'Date & time'], ['subject', 'Before a class (subject)'], ['location', 'Location check-in']], d.trigger, 'data-ch="remTrig"')) +
    '<div class="full fgrid" data-show="time">' + C.field('Date', C.input('date', d.date, 'date')) + C.field('Time', C.input('time', d.time, 'time')) + C.field('Repeat', C.select('repeat', [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['custom', 'Custom interval']], d.repeat, 'data-ch="remTrig"')) + C.field('Every (days)', C.input('interval', d.interval, 'number', 'min="1"'), 'iv') + '</div>' +
    C.field('Subject', C.select('subject', C.subjOpts(d.subject), d.subject), 'sub') +
    C.field('Location', C.input('location', d.location, 'text', 'placeholder="Main Library"'), 'loc') +
    C.field('Remind me early', C.select('lead', [[0, 'At the time'], [5, '5 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before'], [2880, '2 days before']], d.lead), 'lead') +
    '</div></form>', (isNew ? '' : '<button class="btn danger" data-act="delReminder" data-id="' + d.id + '">' + ic('trash', 'sm') + 'Delete</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="rform">Save</button>');
  UI.editRem = d;
  const sync = () => { const f = formData(m); $('[data-show=time]', m).style.display = f.trigger === 'time' ? '' : 'none'; $('.iv', m).style.display = f.repeat === 'custom' ? '' : 'none'; $('.loc', m).style.display = f.trigger === 'location' ? '' : 'none'; $('.lead', m).style.display = f.trigger === 'location' ? 'none' : ''; };
  UI.remSync = sync; sync();
}
A.remTrig = () => UI.remSync && UI.remSync();
A.saveReminder = form => { const f = formData(form), d = UI.editRem; Object.assign(d, f, { interval: +f.interval || 1, lead: +f.lead || 0, fired: '' }); const i = S.reminders.findIndex(x => x.id === d.id); if (i >= 0) S.reminders[i] = d; else S.reminders.unshift(d); Store.save('reminders'); closeModal(); toast('Reminder saved', reminderWhen(d), 'bell'); rerender(); };
A.delReminder = el => { S.reminders = S.reminders.filter(r => r.id !== el.dataset.id); Store.save('reminders'); closeModal(); rerender(); };
