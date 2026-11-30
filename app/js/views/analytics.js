/* Analytics: study hours, focus, task completion, subject performance, attendance, heatmap; week / month / year */
'use strict';
V.analytics = {
  title: 'Analytics',
  render() {
    const r = UI.anaRange || 'month', today = D.today();
    const len = r === 'week' ? 7 : r === 'month' ? 30 : 365; const from = D.add(today, -(len - 1)), pFrom = D.add(from, -len), pTo = D.add(from, -1);
    const inR = (d, a, b) => d >= a && d <= b;
    const ses = S.sessions.filter(s => inR(s.date, from, today)), pses = S.sessions.filter(s => inR(s.date, pFrom, pTo));
    const mins = sum(ses.map(s => s.minutes)), pmins = sum(pses.map(s => s.minutes));
    const done = S.tasks.filter(t => t.completed && inR(t.completed, from, today)).length, pdone = S.tasks.filter(t => t.completed && inR(t.completed, pFrom, pTo)).length;
    const dueIn = S.tasks.filter(t => t.due && inR(t.due, from, today) && !t.archived); const rate = pct(dueIn.filter(t => t.status === 'done').length, dueIn.length);
    const cards = sum(Object.entries(S.meta.reviews || {}).filter(([d]) => inR(d, from, today)).map(x => x[1]));
    const delta = (a, b) => b ? '<span class="d ' + (a >= b ? 'up' : 'down') + '">' + (a >= b ? '▲ ' : '▼ ') + Math.abs(pct(a - b, b)) + '% vs previous ' + r + '</span>' : '<span class="d faint">—</span>';
    const byDay = Stats.minutesByDay();
    let series, labels;
    if (r === 'year') { const wk = Array.from({ length: 52 }, (_, i) => D.add(D.monday(today), -7 * (51 - i))); series = wk.map(w => Stats.range(w, D.add(w, 6)) / 60); labels = [D.fmt(wk[0], { month: 'short' }), D.fmt(wk[13], { month: 'short' }), D.fmt(wk[26], { month: 'short' }), D.fmt(wk[39], { month: 'short' }), 'Now']; }
    else { const ds = Array.from({ length: len }, (_, i) => D.add(from, i)); series = ds.map(d => (byDay[d] || 0) / 60); labels = r === 'week' ? ds.map(d => D.wd(d)) : [D.fmt(ds[0]), D.fmt(ds[10]), D.fmt(ds[20]), 'Today']; }
    const prevSeries = r === 'year' ? null : Array.from({ length: len }, (_, i) => (byDay[D.add(pFrom, i)] || 0) / 60);
    const bySubj = S.subjects.map(s => ({ l: s.name, v: sum(ses.filter(x => x.subject === s.id).map(x => x.minutes)), c: s.color })).filter(x => x.v).map(x => ({ ...x, t: D.dur(x.v) }));
    const wd = [1, 2, 3, 4, 5, 6, 0].map(k => { const days = Array.from({ length: len }, (_, i) => D.add(from, i)).filter(d => D.dow(d) === k); return { l: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][k], v: Math.round(sum(days.map(d => byDay[d] || 0)) / Math.max(1, days.length)) }; });
    const best = wd.reduce((a, b) => b.v > a.v ? b : a, wd[0]);
    const hours = Array.from({ length: 16 }, (_, i) => i + 7).map(h => ({ l: h % 3 === 1 ? D.t12(D.hm(h * 60)).replace(':00', '') : '', v: sum(ses.filter(s => Math.floor(D.mins(s.start) / 60) === h).map(s => s.minutes)), tip: D.t12(D.hm(h * 60)) }));
    const weeks8 = Array.from({ length: 8 }, (_, i) => D.add(D.monday(today), -7 * (7 - i)));
    const months6 = Array.from({ length: 6 }, (_, i) => { const d = D.parse(today); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return D.iso(d); });
    const mEnd = m => { const d = D.parse(m); d.setMonth(d.getMonth() + 1); d.setDate(0); return D.iso(d); };
    const headline = mins >= pmins ? 'You studied ' + D.dur(mins) + ' this ' + r + ' — ' + (pmins ? pct(mins - pmins, pmins) + '% more than the ' + r + ' before.' : 'great start.') : 'You studied ' + D.dur(mins) + ' this ' + r + ', ' + pct(pmins - mins, pmins) + '% less than the ' + r + ' before.';
    return C.head('Analytics', esc(headline), C.seg([['week', 'Week'], ['month', 'Month'], ['year', 'Year']], r, 'anaRange')) +
      '<div class="grid" style="margin-bottom:16px">' + [
        ['Study hours', (mins / 60).toFixed(1) + 'h', delta(mins, pmins)], ['Focus sessions', ses.length, '<span class="d faint">avg ' + D.dur(ses.length ? mins / ses.length : 0) + ' each</span>'],
        ['Tasks completed', done, delta(done, pdone)], ['On-time completion', rate + '%', '<span class="d faint">' + dueIn.length + ' tasks were due</span>'],
        ['Attendance', Stats.attendance() + '%', '<span class="d faint">all courses, this term</span>'], ['Cards reviewed', cards, '<span class="d faint">' + Stats.streak() + '-day streak</span>']
      ].map(([l, v, d]) => '<div class="card kpi k2"><span class="l">' + l + '</span><span class="v">' + v + '</span>' + d + '</div>').join('') + '</div>' +
      '<div class="grid">' +
      '<div class="c8">' + C.card('Study hours ' + (r === 'year' ? 'per week' : 'per day'), 'chart', Chart.line(series, { h: 220, labels, comp: prevSeries }) + (prevSeries ? '<p class="faint tiny" style="margin-top:8px">Dashed line: previous ' + r + '.</p>' : '')) + '</div>' +
      '<div class="c4">' + C.card('Time by subject', 'book', bySubj.length ? Chart.donut(bySubj, D.dur(mins)) : '<p class="muted small">No sessions in this range.</p>') + '</div>' +
      '<div class="c12">' + C.card('Study heatmap · last 26 weeks', 'cal', Chart.heat(byDay, 26)) + '</div>' +
      '<div class="c6">' + C.card('Average by weekday', 'cal', Chart.bars(wd.map(x => ({ ...x, tip: D.dur(x.v), hl: x === best })), { h: 150 }) + '<p class="faint tiny" style="margin-top:8px">' + best.l + ' is your strongest day (' + D.dur(best.v) + ' on average).</p>') + '</div>' +
      '<div class="c6">' + C.card('Focus by time of day', 'clock', Chart.bars(hours.map(x => ({ ...x, tip: x.tip + ' · ' + D.dur(x.v) })), { h: 150 })) + '</div>' +
      '<div class="c6">' + C.card('Weekly progress · tasks completed', 'tasks', Chart.bars(weeks8.map((w, i) => ({ l: D.fmt(w, { month: 'numeric', day: 'numeric' }), v: S.tasks.filter(t => t.completed && inR(t.completed, w, D.add(w, 6))).length, hl: i === 7 })), { h: 140, unit: ' tasks' })) + '</div>' +
      '<div class="c6">' + C.card('Monthly progress · study hours', 'chart', Chart.bars(months6.map((m, i) => ({ l: D.fmt(m, { month: 'short' }), v: Math.round(Stats.range(m, mEnd(m)) / 6) / 10, hl: i === 5 })), { h: 140, unit: 'h' })) + '</div>' +
      '<div class="c12">' + C.card('Subject performance', 'award', '<div class="scroll"><table class="stack" style="width:100%;border-collapse:collapse;font-size:14px;min-width:0"><thead><tr style="color:var(--ink2);text-align:left"><th style="padding:8px 0;font-weight:500">Subject</th><th style="font-weight:500">Grade</th><th style="font-weight:500;text-align:right">Target</th><th style="font-weight:500;text-align:right">Attendance</th><th style="font-weight:500;text-align:right">Hours (' + r + ')</th><th style="font-weight:500;width:28%">Progress to target</th></tr></thead><tbody>' + S.subjects.map(s => { const g = Stats.grade(s); const h = sum(ses.filter(x => x.subject === s.id).map(x => x.minutes)) / 60; return '<tr style="border-top:1px solid var(--line)"><td style="padding:10px 0"><span class="row gap6"><span class="dot" style="--c:' + s.color + '"></span>' + esc(s.name) + '</span></td><td class="mono">' + Stats.letter(g) + ' · ' + g.toFixed(1) + '%</td><td class="mono" style="text-align:right">' + s.target + '%</td><td class="mono" style="text-align:right">' + pct(s.attendance.attended, s.attendance.total) + '%</td><td class="mono" style="text-align:right">' + h.toFixed(1) + '</td><td>' + C.bar(Math.min(100, g / s.target * 100), g >= s.target ? 'var(--ok)' : s.color) + '</td></tr>'; }).join('') + '</tbody></table></div>') + '</div>' +
      '</div><p class="note-sample">Figures come from your logged focus sessions, tasks, flashcard reviews and grades in StudentOS.</p>';
  }
};
A.anaRange = el => { UI.anaRange = el.dataset.v; rerender(); };
