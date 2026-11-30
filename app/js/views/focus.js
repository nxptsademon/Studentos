/* Focus: pomodoro / custom / countdown / stopwatch engine, ambient sound generator, session statistics */
'use strict';
const Timer = {
  s: { mode: 'pomodoro', phase: 'focus', running: false, endAt: 0, left: null, elapsed: 0, startedAt: 0, cycle: 0, subject: '', task: '', focusStart: 0, lastNudge: 0 },
  phaseLen() {
    const p = S.prefs, s = this.s;
    if (s.mode === 'pomodoro') return (s.phase === 'focus' ? p.pomodoro.focus : s.phase === 'short' ? p.pomodoro.short : p.pomodoro.long) * 60;
    if (s.mode === 'custom') return (s.phase === 'focus' ? p.custom.focus : p.custom.brk) * 60;
    if (s.mode === 'countdown') return (p.countdown || 30) * 60;
    return 0;
  },
  remaining() { const s = this.s; if (s.mode === 'stopwatch') return this.elapsedSec(); if (s.running) return Math.max(0, (s.endAt - Date.now()) / 1000); return s.left == null ? this.phaseLen() : s.left; },
  elapsedSec() { const s = this.s; return s.elapsed + (s.running ? (Date.now() - s.startedAt) / 1000 : 0); },
  progress() { const s = this.s; if (s.mode === 'stopwatch') return (this.elapsedSec() % 3600) / 3600; const L = this.phaseLen(); return L ? 1 - this.remaining() / L : 0; },
  toggle() {
    const s = this.s; audio();
    if (s.running) { if (s.mode === 'stopwatch') s.elapsed = this.elapsedSec(); else s.left = this.remaining(); s.running = false; }
    else { if (s.mode === 'stopwatch') s.startedAt = Date.now(); else s.endAt = Date.now() + this.remaining() * 1000; if (s.phase === 'focus' && !s.focusStart) s.focusStart = Date.now(); s.running = true; }
    this.persist(); this.loop(); this.paint();
  },
  reset(log = true) {
    const s = this.s;
    if (log) { const m = s.mode === 'stopwatch' ? this.elapsedSec() / 60 : s.phase === 'focus' && s.focusStart ? (this.phaseLen() - this.remaining()) / 60 : 0; if (m >= 1) this.log(m); }
    Object.assign(s, { running: false, left: null, elapsed: 0, startedAt: 0, focusStart: 0, lastNudge: 0 }); if (s.mode !== 'pomodoro' && s.mode !== 'custom') s.phase = 'focus';
    this.persist(); this.paint();
  },
  setMode(m) { this.reset(); this.s.mode = m; this.s.phase = 'focus'; this.s.cycle = 0; this.persist(); },
  skip() { const s = this.s; if (s.mode === 'stopwatch' || s.mode === 'countdown') { this.reset(); return; } if (s.phase === 'focus') { const m = (this.phaseLen() - this.remaining()) / 60; if (m >= 1) this.log(m); } this.next(false); },
  next(auto) {
    const s = this.s, p = S.prefs;
    if (s.phase === 'focus') { s.cycle++; s.phase = s.mode === 'pomodoro' && s.cycle % p.pomodoro.every === 0 ? 'long' : 'short'; if (s.mode === 'custom') s.phase = 'short'; }
    else s.phase = 'focus';
    Object.assign(s, { running: false, left: null, focusStart: 0 });
    if (auto && s.phase !== 'focus' && p.breakReminders) { s.running = true; s.endAt = Date.now() + this.phaseLen() * 1000; }
    this.persist(); this.loop(); this.paint();
  },
  complete() {
    const s = this.s; chime('done');
    if (s.phase === 'focus') { const m = this.phaseLen() / 60; this.log(m); toast('Focus session complete  +' + Math.round(m) + ' XP', S.prefs.breakReminders && s.mode !== 'countdown' ? 'Break started — stand up, stretch, drink water.' : 'Nice work.', 'timer', 8000); }
    else toast('Break over', 'Ready for the next focus block?', 'timer', 8000);
    if (s.mode === 'countdown') { this.reset(false); return; }
    this.next(true);
  },
  log(minutes) {
    const s = this.s; const st = new Date(s.focusStart || Date.now() - minutes * 60000);
    S.sessions.push({ id: uid(), date: D.iso(st), start: D.hm(st.getHours() * 60 + st.getMinutes()), minutes: Math.round(minutes), subject: s.subject || '', mode: s.mode, task: s.task || '' });
    s.focusStart = 0; Store.save('sessions'); if (route !== 'focus') sideFoot && $('#xpcard') && sideFoot();
  },
  tick() {
    const s = this.s; if (!s.running) return;
    if (s.mode !== 'stopwatch' && this.remaining() <= 0) { this.complete(); }
    else if (s.mode === 'stopwatch' && S.prefs.breakReminders) { const e = this.elapsedSec(); const k = Math.floor(e / 3000); if (k > (s.lastNudge || 0)) { s.lastNudge = k; chime(); toast('Time for a break?', 'You’ve been going for ' + D.dur(e / 60) + '. A 5-minute pause helps you retain more.', 'coffee', 9000); } }
    this.paint();
  },
  loop() { clearInterval(this._iv); if (this.s.running) this._iv = setInterval(() => this.tick(), 250); },
  persist() { lsSet('sos:timer', this.s); },
  restore() { const t = lsGet('sos:timer', null); if (t) Object.assign(this.s, t); if (this.s.running && this.s.mode !== 'stopwatch' && this.remaining() <= 0) { this.s.running = false; this.s.left = 0; } this.loop(); this.paint(); },
  label() { const s = this.s; if (s.mode === 'stopwatch') return s.running ? 'Stopwatch running' : s.elapsed ? 'Paused' : 'Stopwatch'; if (s.mode === 'countdown') return s.running ? 'Countdown' : 'Countdown ready'; return s.phase === 'focus' ? (s.running ? 'Focus' : s.focusStart ? 'Paused' : 'Ready to focus') : s.phase === 'short' ? 'Short break' : 'Long break'; },
  paint() {
    const s = this.s, r = this.remaining(), txt = D.clock(r);
    $$('[data-timer=clock]').forEach(el => el.textContent = txt);
    $$('[data-timer=phase]').forEach(el => el.textContent = this.label() + (s.task ? ' · ' + ((S.tasks.find(t => t.id === s.task) || {}).title || '') : s.subject ? ' · ' + subjName(s.subject) : ''));
    $$('[data-timer=toggle]').forEach(el => el.innerHTML = ic(s.running ? 'pause' : 'play', 'sm') + (s.running ? 'Pause' : s.focusStart || s.elapsed || s.left != null ? 'Resume' : 'Start'));
    const prg = $('#ringPrg'); if (prg) prg.style.strokeDashoffset = String(1 - this.progress());
    $$('[data-timer=bar]').forEach(el => el.style.width = (this.progress() * 100) + '%');
    $$('.cycles i').forEach((el, i) => el.classList.toggle('on', i < (s.cycle % S.prefs.pomodoro.every)));
    const pill = $('#timerPill'); if (pill) { pill.classList.toggle('on', s.running && route !== 'focus'); pill.querySelector('span').textContent = txt + ' · ' + this.label(); }
    if (s.running) document.title = txt + ' · ' + this.label(); else if (V[route]) document.title = V[route].title + ' · StudentOS';
  }
};
A.timerToggle = () => Timer.toggle();
A.timerReset = () => Timer.reset();
A.timerSkip = () => Timer.skip();
A.timerMode = el => { Timer.setMode(el.dataset.v); rerender(); };
A.timerSubj = el => { Timer.s.subject = el.value; Timer.s.task = ''; Timer.persist(); rerender(); };
A.timerTask = el => { Timer.s.task = el.value; const t = S.tasks.find(x => x.id === el.value); if (t && t.subject) Timer.s.subject = t.subject; Timer.persist(); rerender(); };
A.timerLen = el => { const k = el.dataset.k, v = clamp(+el.value || 1, 1, 600); const p = S.prefs; if (k === 'countdown') p.countdown = v; else if (k.startsWith('p.')) p.pomodoro[k.slice(2)] = v; else p.custom[k.slice(2)] = v; Store.save('prefs'); if (!Timer.s.running) { Timer.s.left = null; Timer.paint(); } };
A.zen = () => {
  UI.zen = true; const w = document.createElement('div'); w.className = 'zen'; w.id = 'zen';
  w.innerHTML = '<div class="ph" data-timer="phase"></div><div class="big" data-timer="clock"></div><div class="zbar"><i data-timer="bar"></i></div><div class="row"><button class="btn" data-act="timerToggle" data-timer="toggle"></button><button class="btn" data-act="timerSkip">' + ic('skip', 'sm') + 'Skip</button><button class="btn" data-act="zenExit">' + ic('x', 'sm') + 'Exit</button></div><div class="ph small">Space to pause · Esc to exit</div>';
  document.body.appendChild(w); Timer.paint();
  try { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); p && p.catch && p.catch(() => { }); } catch (e) { }
};
A.zenExit = () => { UI.zen = false; const z = $('#zen'); z && z.remove(); try { document.fullscreenElement && document.exitFullscreen().catch(() => { }); } catch (e) { } };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && UI.zen) { /* keep overlay; user exits with Esc/Exit */ } });

/* ---------- generated ambient sound (no files needed) ---------- */
const Ambient = {
  on: new Set(), nodes: {}, vol: .5, master: null,
  noise(ac, kind) {
    const len = ac.sampleRate * 3, b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0, b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else if (kind === 'pink') { b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .22; } else d[i] = w * .35; } }
    const src = ac.createBufferSource(); src.buffer = b; src.loop = true; return src;
  },
  make(k) {
    const ac = audio(); if (!ac) return null;
    if (!this.master) { this.master = ac.createGain(); this.master.gain.value = this.vol; this.master.connect(ac.destination); }
    const out = ac.createGain(); out.gain.value = 0; out.connect(this.master); const parts = [out]; let timer = null;
    const flt = (type, f, q = .7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
    if (k === 'white' || k === 'brown') { const n = this.noise(ac, k); n.connect(out); n.start(); parts.push(n); }
    if (k === 'rain') { const n = this.noise(ac, 'pink'); const hp = flt('highpass', 400), lp = flt('lowpass', 6000); n.connect(hp).connect(lp).connect(out); n.start(); parts.push(n);
      const drops = () => { const t = ac.currentTime; for (let i = 0; i < 6; i++) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 1800 + Math.random() * 2600; const st = t + Math.random() * .5; g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(.012, st + .003); g.gain.exponentialRampToValueAtTime(.0001, st + .05); o.connect(g).connect(out); o.start(st); o.stop(st + .06); } }; timer = setInterval(drops, 500); }
    if (k === 'ocean') { const n = this.noise(ac, 'brown'); const lp = flt('lowpass', 900); const g = ac.createGain(); g.gain.value = .5; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .09; lg.gain.value = .45; lfo.connect(lg).connect(g.gain); n.connect(lp).connect(g).connect(out); n.start(); lfo.start(); parts.push(n, lfo); }
    if (k === 'cafe') { const n = this.noise(ac, 'pink'); const bp = flt('bandpass', 500, .5); const g = ac.createGain(); g.gain.value = .9; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .3; lg.gain.value = .25; lfo.connect(lg).connect(g.gain); n.connect(bp).connect(g).connect(out); n.start(); lfo.start(); parts.push(n, lfo);
      timer = setInterval(() => { if (Math.random() < .35) { const t = ac.currentTime, o = ac.createOscillator(), gg = ac.createGain(); o.type = 'sine'; o.frequency.value = 2400 + Math.random() * 1600; gg.gain.setValueAtTime(.02, t); gg.gain.exponentialRampToValueAtTime(.0001, t + .4); o.connect(gg).connect(out); o.start(t); o.stop(t + .45); } }, 1400); }
    if (k === 'lofi') { // gentle chord pad: Fmaj7 – Em7 – Dm7 – Cmaj7
      const chords = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]]; let i = 0; const lp = flt('lowpass', 1100); lp.connect(out);
      const play = () => { const t = ac.currentTime; chords[i++ % 4].forEach((f, j) => { [1, 1.003].forEach(det => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f * det; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .6); g.gain.linearRampToValueAtTime(.035, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 3.4); o.connect(g).connect(lp); o.start(t + j * .03); o.stop(t + 3.5); }); });
        const kick = ac.createOscillator(), kg = ac.createGain(); kick.frequency.setValueAtTime(110, t); kick.frequency.exponentialRampToValueAtTime(40, t + .2); kg.gain.setValueAtTime(.12, t); kg.gain.exponentialRampToValueAtTime(.001, t + .3); kick.connect(kg).connect(out); kick.start(t); kick.stop(t + .3); };
      play(); timer = setInterval(play, 3000); }
    out.gain.linearRampToValueAtTime(1, ac.currentTime + 1.2);
    return { stop: () => { try { out.gain.linearRampToValueAtTime(0, ac.currentTime + .5); } catch (e) { } clearInterval(timer); setTimeout(() => parts.forEach(p => { try { p.stop ? p.stop() : p.disconnect(); } catch (e) { } }), 600); } };
  },
  toggle(k) { if (this.on.has(k)) { this.on.delete(k); this.nodes[k] && this.nodes[k].stop(); delete this.nodes[k]; } else { const n = this.make(k); if (!n) { toast('Sound is unavailable', 'This browser blocked audio playback.', 'vol'); return; } this.nodes[k] = n; this.on.add(k); } },
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
};
const SOUNDS = [['rain', 'Rain', 'rain'], ['ocean', 'Ocean waves', 'waves'], ['cafe', 'Café murmur', 'coffee'], ['brown', 'Brown noise', 'wind'], ['white', 'White noise', 'gauge'], ['lofi', 'Lo-fi pad (music)', 'music']];
A.sound = el => { Ambient.toggle(el.dataset.k); el.classList.toggle('on', Ambient.on.has(el.dataset.k)); };
A.soundVol = el => Ambient.setVol(+el.value / 100);

V.focus = {
  title: 'Focus',
  render() {
    const s = Timer.s, p = S.prefs, today = D.today();
    const todays = S.sessions.filter(x => x.date === today);
    const mins = Stats.minutesByDay();
    const week = Array.from({ length: 7 }, (_, i) => D.add(Stats.weekStart(), i));
    const last30 = Array.from({ length: 30 }, (_, i) => D.add(today, i - 29));
    const lastWeekMin = Stats.range(D.add(Stats.weekStart(), -7), D.add(Stats.weekStart(), -1)), thisWeekMin = Stats.range(Stats.weekStart(), D.add(Stats.weekStart(), 6));
    const openTasks = S.tasks.filter(t => !t.archived && t.status !== 'done');
    const lenInputs = s.mode === 'pomodoro' ? [['p.focus', 'Focus', p.pomodoro.focus], ['p.short', 'Short break', p.pomodoro.short], ['p.long', 'Long break', p.pomodoro.long], ['p.every', 'Long break every', p.pomodoro.every]] : s.mode === 'custom' ? [['c.focus', 'Focus', p.custom.focus], ['c.brk', 'Break', p.custom.brk]] : s.mode === 'countdown' ? [['countdown', 'Minutes', p.countdown]] : [];
    const recent = S.sessions.slice(-8).reverse();
    return C.head('Focus', 'Deep work, measured. ' + D.dur(Stats.minutesOn(today)) + ' focused today.', C.btn('Fullscreen focus', 'zen', '', 'max')) +
      '<div class="focus-hero"><section class="card ring-wrap">' + C.seg([['pomodoro', 'Pomodoro'], ['custom', 'Custom'], ['countdown', 'Countdown'], ['stopwatch', 'Stopwatch']], s.mode, 'timerMode') +
      '<div class="ring"><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="54" fill="none" stroke-width="5"/><circle id="ringPrg" class="prg" cx="60" cy="60" r="54" fill="none" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></svg><div class="ctr"><span class="ph" data-timer="phase"></span><span class="big" data-timer="clock"></span>' + (s.mode === 'pomodoro' ? '<div class="cycles" aria-label="Pomodoro cycle">' + Array.from({ length: p.pomodoro.every }, () => '<i></i>').join('') + '</div>' : '') + '</div></div>' +
      '<div class="row"><button class="btn acc" style="min-width:130px;min-height:46px;font-size:15px" data-act="timerToggle" data-timer="toggle"></button>' + C.ibtn('reset', 'timerReset', 'Reset (logs time so far)', '', '') + (s.mode === 'pomodoro' || s.mode === 'custom' ? C.ibtn('skip', 'timerSkip', 'Skip to next phase') : '') + C.ibtn('max', 'zen', 'Fullscreen focus') + '</div>' +
      '<div class="fgrid" style="width:100%;max-width:520px">' + C.field('Subject', C.select('tsub', C.subjOpts(s.subject, 'No subject'), s.subject, 'data-ch="timerSubj"')) + C.field('Working on', C.select('ttask', [['', 'No specific task']].concat(openTasks.filter(t => !s.subject || t.subject === s.subject).map(t => [t.id, t.title])), s.task, 'data-ch="timerTask"')) + '</div>' +
      (lenInputs.length ? '<div class="row wrap" style="justify-content:center">' + lenInputs.map(([k, l, v]) => '<label class="field" style="width:110px"><span class="tiny">' + l + (k === 'p.every' ? ' (sessions)' : ' (min)') + '</span><input class="in" type="number" min="1" value="' + v + '" data-ch="timerLen" data-k="' + k + '"></label>').join('') + '</div>' : '') +
      '</section><div class="col" style="gap:16px">' +
      C.card('Today', 'clock', '<div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:12px"><div class="kpi"><span class="v">' + D.dur(sum(todays.map(x => x.minutes))) + '</span><span class="l">Focused</span></div><div class="kpi"><span class="v">' + todays.length + '</span><span class="l">Sessions</span></div><div class="kpi"><span class="v">' + Stats.streak() + '</span><span class="l">Day streak</span></div></div>') +
      C.card('Session history', 'list', recent.length ? '<div class="list">' + recent.map(x => '<div class="li"><span class="dot" style="--c:' + subjColor(x.subject) + '"></span><div class="sp" style="min-width:0"><div class="t trunc">' + esc(x.task ? ((S.tasks.find(t => t.id === x.task) || {}).title || subjName(x.subject)) : subjName(x.subject)) + '</div><div class="s">' + D.rel(x.date) + ' · ' + D.t12(x.start) + ' · ' + esc(x.mode) + '</div></div><span class="mono small">' + D.dur(x.minutes) + '</span></div>').join('') + '</div>' : C.empty('timer', 'No sessions yet', 'Start the timer to log your first session.')) +
      C.card('Break reminders', 'coffee', '<div class="row sb"><span class="small muted" style="max-width:34ch">Auto-start breaks after focus, and nudge every 50 minutes on the stopwatch.</span>' + C.sw(p.breakReminders, 'prefToggle', 'data-k="breakReminders"', 'Break reminders') + '</div>') +
      '</div></div>' +
      '<div class="grid" style="margin-top:16px">' +
      '<div class="c5">' + C.card('Ambient sound & music', 'vol', '<div class="sounds">' + SOUNDS.map(([k, l, i]) => '<button class="snd ' + (Ambient.on.has(k) ? 'on' : '') + '" data-act="sound" data-k="' + k + '" aria-pressed="' + Ambient.on.has(k) + '">' + ic(i) + l + '</button>').join('') + '</div><label class="row" style="margin-top:14px">' + ic('vol', 'sm') + '<input type="range" min="0" max="100" value="' + Math.round(Ambient.vol * 100) + '" data-in="soundVol" aria-label="Volume"></label><p class="faint tiny" style="margin-top:8px">Generated live in your browser — mix several at once.</p>') + '</div>' +
      '<div class="c7">' + C.card('This week', 'chart', '<div class="row" style="gap:24px;margin-bottom:8px"><div class="kpi"><span class="v">' + D.dur(thisWeekMin) + '</span><span class="l">This week</span></div><div class="kpi"><span class="v">' + D.dur(lastWeekMin) + '</span><span class="l">Last week</span></div><div class="kpi"><span class="d ' + (thisWeekMin >= lastWeekMin ? 'up' : 'down') + '">' + (lastWeekMin ? (thisWeekMin >= lastWeekMin ? '▲ ' : '▼ ') + Math.abs(pct(thisWeekMin - lastWeekMin, lastWeekMin)) + '% vs last week' : '') + '</span></div></div>' + Chart.bars(week.map(d => ({ l: D.wd(d), v: mins[d] || 0, tip: D.dur(mins[d] || 0), hl: d === today })), { h: 150 })) + '</div>' +
      '<div class="c12">' + C.card('Last 30 days', 'chart', Chart.line(last30.map(d => (mins[d] || 0) / 60), { h: 170, labels: [D.fmt(last30[0]), D.fmt(last30[10]), D.fmt(last30[20]), 'Today'] }) + '<p class="faint tiny" style="margin-top:6px">Hours of focus per day. Monthly and yearly trends are in Analytics.</p>', '<a class="link" href="#analytics">Analytics →</a>') + '</div></div>';
  },
  mount() { Timer.paint(); }
};
A.prefToggle = el => { const k = el.dataset.k; S.prefs[k] = !S.prefs[k]; el.classList.toggle('on', S.prefs[k]); el.setAttribute('aria-checked', S.prefs[k]); Store.save('prefs'); applyTheme(); };
