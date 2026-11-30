/* StudentOS — core: utilities, dates, icons, state store, cloud sync, UI primitives, charts, markdown */
'use strict';
var S = {};            // persisted state, one object per key
var UI = {};           // view state (not synced)
var V = {};            // views: V[name] = {title, render(), mount?()}
var A = {};            // click/input actions: A[name](el, ev)
var CAP = {};          // platform capabilities once resolved

/* ---------------- utils ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((x, y) => x + (+y || 0), 0);
const by = (k, dir = 1) => (a, b) => (a[k] > b[k] ? dir : a[k] < b[k] ? -dir : 0);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const fmtBytes = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
const safeUrl = u => /^(https:\/\/|data:image\/|\/_blob\/|blob:)/.test(String(u || '')) ? u : '';
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

/* ---------------- dates ---------------- */
const DAY = 86400000;
const D = {
  now: () => new Date(),
  iso(d = new Date()) { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); },
  today() { return D.iso(new Date()); },
  parse(s) { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
  add(s, n) { const d = D.parse(s); d.setDate(d.getDate() + n); return D.iso(d); },
  diff(a, b) { return Math.round((D.parse(a) - D.parse(b)) / DAY); },
  dow(s) { return D.parse(s).getDay(); },            // 0 = Sunday
  monday(s) { const d = D.dow(s); return D.add(s, d === 0 ? -6 : 1 - d); },
  locale() { return (S.prefs && S.prefs.lang) || 'en-US'; },
  fmt(s, o) { if (!s) return ''; return D.parse(s).toLocaleDateString(D.locale(), o || { month: 'short', day: 'numeric' }); },
  long(s) { return D.fmt(s, { weekday: 'long', month: 'long', day: 'numeric' }); },
  wd(s, l = 'short') { return D.fmt(s, { weekday: l }); },
  mins(hm) { if (!hm) return 0; const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); },
  hm(m) { m = Math.round(m); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); },
  t12(hm) { if (!hm) return ''; const m = D.mins(hm); const h = Math.floor(m / 60), mm = m % 60; if (S.prefs && S.prefs.clock24) return D.hm(m); return ((h + 11) % 12 + 1) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); },
  nowMins() { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); },
  rel(s) {
    if (!s) return ''; const n = D.diff(s, D.today());
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    if (n > 1 && n < 7) return D.wd(s, 'long'); if (n < 0) return Math.abs(n) + 'd ago'; return D.fmt(s);
  },
  dur(min) { min = Math.round(min); if (min < 60) return min + 'm'; const h = Math.floor(min / 60), m = min % 60; return h + 'h' + (m ? ' ' + m + 'm' : ''); },
  clock(sec) { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0'); },
  monthGrid(y, m) { // returns 42 iso dates starting Monday
    const first = new Date(y, m, 1); let start = D.monday(D.iso(first)); const out = [];
    for (let i = 0; i < 42; i++) out.push(D.add(start, i)); return out;
  }
};

/* ---------------- icons (stroke, 24 grid) ---------------- */
const ICONS = {
  home: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  tasks: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4M12 2v3"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  planner: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18M8 14h4M8 18h8"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68 1.65 1.65 0 0 0 10 3.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  pin: '<path d="M12 17v5M9 10.8V4h6v6.8l3 3.2v2H6v-2z"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  clip: '<path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
  play: '<path d="M7 4v16l13-8z"/>', pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  skip: '<path d="m5 4 10 8-10 8zM19 5v14"/>', reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  max: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  vol: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  rain: '<path d="M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3"/><path d="M8 19v2M8 13v2M16 19v2M16 13v2M12 21v2M12 15v2"/>',
  waves: '<path d="M2 6c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 12c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>',
  wind: '<path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2"/>',
  fire: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.4 1.4 1.3 2.8 2.5 2.8z"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
  mappin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>', monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  dl: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', ul: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  key: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>',
  img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>', table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  sigma: '<path d="M18 7V4H6l6 8-6 8h12v-3"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  checklist: '<path d="m3 7 2 2 4-4M3 17l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
  bold: '<path d="M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z"/>', italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>', heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
  kanban: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>', sort: '<path d="M3 6h18M6 12h12M10 18h4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  cap: '<path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5M22 10v6"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M1 21a8 8 0 0 1 16 0M17 3.1a4 4 0 0 1 0 7.8M23 21a8 8 0 0 0-4-6.9"/>',
  brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  flask: '<path d="M9 2h6M10 2v7.5L4.5 19A2 2 0 0 0 6.2 22h11.6a2 2 0 0 0 1.7-3L14 9.5V2M7 15h10"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  brain: '<path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24A2.5 2.5 0 0 1 9.5 2zM14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24A2.5 2.5 0 0 0 14.5 2z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h1.5a1.5 1.5 0 0 1 0 3H8v-3zm0 3v2M14 13v5M14 13h2M14 15.5h1.5"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', arrow: '<path d="M5 12h14M13 5l7 7-7 7"/>', info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  offline: '<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.1-1.6M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 11 4.4M12 20h.01"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  wand: '<path d="m15 4 5 5M3 21 14 10M17 2v4M15 4h4M20 13v4M18 15h4"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>', gauge: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  pen: '<path d="M3 21v-4L16.5 3.5a2.1 2.1 0 0 1 3 3L6 20z"/>', medal: '<circle cx="12" cy="15" r="6"/><path d="M8.2 10.5 5 2h4l3 6 3-6h4l-3.2 8.5"/>',
  school: '<path d="M14 22v-4a2 2 0 1 0-4 0v4M18 10l4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2M18 5v17M6 5v17M12 2 6 5h12z"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>'
};
const ic = (n, c = '') => '<svg class="i ' + c + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || ICONS.info) + '</svg>';

/* ---------------- state store + sync ---------------- */
const KEYS = ['profile', 'subjects', 'tasks', 'notes', 'folders', 'decks', 'activities', 'reminders', 'sessions', 'events', 'blocks', 'goals', 'files', 'chats', 'prefs', 'meta', 'wallpaper', 'integrations', 'timetable'];
const Store = {
  stamps: {}, dirty: new Set(), cloud: null, uidv: null, ready: false, status: 'local', writing: false,
  loadLocal() {
    let any = false;
    KEYS.forEach(k => { const w = lsGet('sos:' + k, null); if (w && 'v' in w) { S[k] = w.v; Store.stamps[k] = w.t || 0; any = true; } });
    return any;
  },
  save(...keys) {
    if (typeof Undo !== 'undefined') Undo.capture(keys);
    const t = Date.now();
    keys.forEach(k => { Store.stamps[k] = t; if (!lsSet('sos:' + k, { v: S[k], t })) Store.localFull = true; Store.dirty.add(k); });
    Store.flush();
  },
  flush: debounce(async function () {
    if (!Store.cloud || !Store.ready || Store.writing) return;
    Store.writing = true; Store.setStatus('busy');
    try {
      while (Store.dirty.size) {
        const k = Store.dirty.values().next().value; Store.dirty.delete(k);
        try { await Store.ref(k).set({ v: S[k], t: Store.stamps[k] }); }
        catch (e) {
          if (e && e.code === 'invalid_argument') toast('Too large to sync', 'Your ' + k + ' stay saved on this device. Remove big embedded images to sync them.', 'cloud');
          else if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 800 + Math.random() * 800)); Store.dirty.add(k); }
          else if (e && (e.code === 'quota_exceeded' || e.code === 'resource_exhausted')) { toast('Cloud storage is full', 'Changes stay on this device for now.', 'cloud'); break; }
          else { Store.cloud = null; break; }
        }
      }
    } finally { Store.writing = false; Store.setStatus(Store.cloud ? 'ok' : 'local'); if (Store.dirty.size && Store.cloud) Store.flush(); }
  }, 1200),
  ref(k) { return Store.cloud.doc('data/users/' + Store.uidv + '/' + k); },
  setStatus(s) { Store.status = s; const el = $('#sync'); if (el) { el.className = 'sync ' + (s === 'ok' ? 'ok' : s === 'busy' ? 'busy' : ''); el.lastChild.textContent = s === 'ok' ? 'Synced to your account' : s === 'busy' ? 'Syncing…' : 'Saved on this device'; } },
  async connect(freshSeed) {
    if (!window.claude || !window.claude.use) return;
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      CAP.user = user;
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      Store.cloud = db; Store.uidv = id; Store.setStatus('busy');
      const timer = setTimeout(() => { if (!Store.ready) Store.setStatus('local'); }, 10000);
      const snaps = await Promise.all(KEYS.map(k => Store.ref(k).get().catch(() => null)));
      clearTimeout(timer);
      let changed = false, cloudAny = snaps.some(s => s && s.exists);
      snaps.forEach((s, i) => {
        const k = KEYS[i];
        if (s && s.exists) {
          const d = s.data(); const ct = d.t || 0;
          if ((freshSeed && cloudAny) || ct > (Store.stamps[k] || 0)) { S[k] = JSON.parse(JSON.stringify(d.v)); Store.stamps[k] = ct; lsSet('sos:' + k, { v: S[k], t: ct }); changed = true; }
          else if ((Store.stamps[k] || 0) > ct) Store.dirty.add(k);
        } else if (S[k] !== undefined && !(freshSeed && cloudAny)) Store.dirty.add(k);
      });
      Store.ready = true; Store.setStatus('ok');
      if (changed) { migrate(); Undo.reset(); Undo.stack = []; render(); }
      Store.flush();
    } catch (e) { Store.cloud = null; Store.setStatus('local'); }
  }
};

/* ---------------- undo: one step per user action, Ctrl+Z or the Undo button ----------------
   Every Store.save of a tracked key records what that key looked like before. Saves made in the same
   tick become one action; rapid repeats of the same action (dragging a slider) coalesce into one.
   School-synced values are never restored over: synced fields, lessons, grades, tasks and exams keep
   their current (school) values, so undo only reverts presentation and allowed manual edits. */
const Undo = {
  TRACK: ['prefs', 'wallpaper', 'timetable', 'subjects', 'tasks', 'events', 'blocks', 'goals'],
  shadow: {}, stack: [], pending: null, quiet: 0,
  reset() { this.TRACK.forEach(k => { this.shadow[k] = JSON.stringify(S[k] === undefined ? null : S[k]); }); },
  suspend(fn) { this.quiet++; try { return fn(); } finally { this.quiet--; } },
  async suspendAsync(fn) { this.quiet++; try { return await fn(); } finally { this.quiet--; } },
  capture(keys) {
    keys.forEach(k => {
      if (!this.TRACK.includes(k)) return; const now = JSON.stringify(S[k] === undefined ? null : S[k]); const before = this.shadow[k];
      this.shadow[k] = now; if (this.quiet || before === undefined || before === now) return;
      if (!this.pending) { this.pending = { at: Date.now(), parts: {} }; setTimeout(() => this.commit(), 0); }
      if (!(k in this.pending.parts)) this.pending.parts[k] = before;
    });
  },
  commit() {
    const e = this.pending; this.pending = null; if (!e) return;
    e.keys = Object.keys(e.parts).sort(); e.label = this.label(e);
    const last = this.stack[this.stack.length - 1];
    if (last && last.keys.join() === e.keys.join() && last.label === e.label && e.at - last.at < 1500 && e.label !== 'Task change') { last.at = e.at; } // coalesce slider drags etc.
    else { this.stack.push(e); if (this.stack.length > 40) this.stack.shift(); }
    this.paint();
  },
  label(e) {
    const k = e.keys;
    if (k.includes('timetable')) return 'Timetable edit';
    if (k.includes('prefs')) { try { const b = JSON.parse(e.parts.prefs), a = S.prefs; const ch = Object.keys(Object.assign({}, a, b)).filter(x => JSON.stringify(a[x]) !== JSON.stringify(b[x])); if (ch.some(x => ['dashboards', 'activeDash', 'dashLocked'].includes(x))) return 'Dashboard layout change'; if (ch.includes('nav')) return 'Sidebar change'; if (ch.includes('home')) return 'Home screen change'; if (ch.some(x => ['look', 'theme', 'accent', 'fontSize', 'activeTheme', 'themes', 'lastDark'].includes(x))) return 'Theme change'; } catch (x) { } return 'Settings change'; }
    if (k.includes('wallpaper')) return 'Wallpaper change';
    if (k.includes('subjects')) return 'Subject edit';
    if (k.includes('tasks')) return 'Task change';
    if (k.includes('blocks')) return 'Planner change'; if (k.includes('events')) return 'Event change'; if (k.includes('goals')) return 'Goal change';
    return 'Change';
  },
  run() {
    if (this.pending) this.commit();
    const e = this.stack.pop(); if (!e) { toast('Nothing to undo', '', 'reset', 1600); this.paint(); return; }
    this.suspend(() => {
      e.keys.forEach(k => { const prev = JSON.parse(e.parts[k]); S[k] = this.merge(k, prev, S[k]); });
      if (e.keys.includes('timetable') && typeof rebuildSchedules === 'function') rebuildSchedules();
      Store.save(...e.keys.concat(e.keys.includes('timetable') ? ['subjects'] : []));
    });
    applyTheme(); render();
    toast('Undone: ' + e.label.toLowerCase(), this.stack.length ? 'Press Ctrl+Z again to undo the previous change.' : '', 'reset', 2600);
    this.paint();
  },
  /* restore a previous value without overwriting anything that currently comes from a school system */
  merge(k, prev, cur) {
    const live = id => typeof connOf === 'function' && !!connOf(id);
    if (k === 'subjects' && Array.isArray(prev)) {
      const byId = Object.fromEntries((cur || []).map(s => [s.id, s]));
      const out = prev.map(p => { const c = byId[p.id]; if (!c) return p; const own = (c.sync && c.sync.own) || {}; const r = Object.assign({}, p);
        Object.keys(own).forEach(f => { if (live(own[f]) && f in c) r[f] = c[f]; });
        r.grades = (p.grades || []).filter(g => !(g.src && live(g.src))).concat((c.grades || []).filter(g => g.src && live(g.src)));
        if (c.sync) r.sync = c.sync; if (c.createdBy) r.createdBy = c.createdBy; return r; });
      (cur || []).forEach(c => { if (!prev.some(p => p.id === c.id) && c.sync && Object.values(c.sync.own || {}).some(live)) out.push(c); });
      return out;
    }
    if ((k === 'tasks' || k === 'events') && Array.isArray(prev)) {
      const byId = Object.fromEntries((cur || []).map(x => [x.id, x]));
      const out = prev.map(p => { const c = byId[p.id]; if (!c || !c.ext || !live(c.ext.conn)) return p; const r = Object.assign({}, p, { ext: c.ext });
        (c.ext.fields || ['title', 'date', 'start', 'end', 'location']).forEach(f => { if (f in c) r[f] = c[f]; }); return r; });
      (cur || []).forEach(c => { if (!prev.some(p => p.id === c.id) && c.ext && live(c.ext.conn)) out.push(c); });
      return out;
    }
    if (k === 'timetable' && prev && cur) {
      const isSchool = l => /^school:/.test(l.src || '') && live(l.src.slice(7));
      const curSchool = (cur.lessons || []).filter(isSchool), notes = Object.fromEntries((prev.lessons || []).filter(isSchool).map(l => [l.id, l.notes]));
      curSchool.forEach(l => { if (l.id in notes) l.notes = notes[l.id]; }); // notes on school lessons are local presentation
      return Object.assign({}, prev, { lessons: (prev.lessons || []).filter(l => !isSchool(l)).concat(curSchool) });
    }
    return prev;
  },
  paint() { const b = $('#undoBtn'); if (!b) return; const e = this.pending || this.stack[this.stack.length - 1]; b.disabled = !e; b.title = e ? 'Undo ' + (e.label || 'last change').toLowerCase() + ' (Ctrl+Z)' : 'Nothing to undo'; }
};
A.undo = () => Undo.run();

/* --------- lookups --------- */
const subj = id => (S.subjects || []).find(s => s.id === id);
const subjColor = id => (subj(id) || {}).color || '#a1a1aa';
const subjName = id => (subj(id) || {}).name || 'General';
const subjCode = id => (subj(id) || {}).code || '';
const COLORS = ['#ff5b14', '#2563eb', '#16a34a', '#db2777', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#52525b', '#0d9488'];

/* ---------------- toasts, modals, sound ---------------- */
function toast(title, body = '', icon = 'bell', ms = 4200) {
  let box = $('#toasts'); if (!box) return;
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = ic(icon) + '<div><b></b><span class="small"></span></div><button class="x" aria-label="Dismiss">' + ic('x', 'sm') + '</button>';
  el.querySelector('b').textContent = title; el.querySelector('span').textContent = body;
  el.querySelector('.x').onclick = () => el.remove();
  box.appendChild(el); setTimeout(() => el.remove(), ms);
  while (box.children.length > 3) box.firstElementChild.remove();
}
let modalStack = [];
function modal(title, body, foot = '', opts = {}) {
  const w = document.createElement('div'); w.className = 'modal-wrap';
  w.innerHTML = '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="modal-h"><h2>' + esc(title) + '</h2><button class="btn ghost icon sm" data-act="closeModal" aria-label="Close">' + ic('x') + '</button></div><div class="modal-b">' + body + '</div>' + (foot ? '<div class="modal-f">' + foot + '</div>' : '') + '</div>';
  w.addEventListener('mousedown', e => { if (e.target === w) closeModal(); });
  document.body.appendChild(w); modalStack.push({ w, onClose: opts.onClose });
  setTimeout(() => { const f = w.querySelector('[autofocus],input:not([type=file]),textarea,select'); if (f && !opts.nofocus) f.focus(); }, 30);
  return w.querySelector('.modal');
}
function closeModal() { const m = modalStack.pop(); if (m) { m.w.remove(); m.onClose && m.onClose(); } }
A.closeModal = closeModal;
function confirmBox(title, text, okLabel, onOk) {
  const m = modal(title, '<p class="muted"></p>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" id="cfOk">' + esc(okLabel) + '</button>');
  m.querySelector('p').textContent = text;
  m.querySelector('#cfOk').onclick = () => { closeModal(); onOk(); };
}
let AC = null;
function audio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; }
function chime(kind = 'soft') {
  if (S.prefs && S.prefs.sound === false) return; const ac = audio(); if (!ac) return;
  const notes = kind === 'done' ? [523.25, 659.25, 783.99] : [659.25, 880];
  notes.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; const t = ac.currentTime + i * .14; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .9); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1); });
}

/* ---------------- tiny components ---------------- */
const C = {
  btn: (label, act, cls = '', icon = '', attrs = '') => '<button class="btn ' + cls + '" data-act="' + act + '" ' + attrs + '>' + (icon ? ic(icon) : '') + (label ? '<span>' + label + '</span>' : '') + '</button>',
  ibtn: (icon, act, label, attrs = '', cls = '') => '<button class="btn ghost icon sm ' + cls + '" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '" ' + attrs + '>' + ic(icon) + '</button>',
  seg: (items, cur, act) => '<div class="seg" role="tablist">' + items.map(([v, l, i]) => '<button role="tab" aria-selected="' + (v === cur) + '" class="' + (v === cur ? 'on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + (i ? ic(i, 'sm') : '') + l + '</button>').join('') + '</div>',
  bar: (p, c) => '<div class="bar"><i style="width:' + clamp(p, 0, 100) + '%;' + (c ? '--c:' + c : '') + '"></i></div>',
  chk: (on, act, attrs = '', round) => '<button class="chk ' + (on ? 'on ' : '') + (round ? 'round' : '') + '" data-act="' + act + '" ' + attrs + ' aria-pressed="' + !!on + '" aria-label="Toggle complete">' + ic('check') + '</button>',
  sw: (on, act, attrs = '', label = '') => '<button class="switch ' + (on ? 'on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" data-act="' + act + '" ' + attrs + '></button>',
  head: (title, sub, acts = '') => '<div class="page-head"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="acts">' + acts + '</div></div>',
  card: (title, icon, body, link = '', cls = '') => '<section class="card ' + cls + '">' + (title ? '<div class="card-h"><h2>' + (icon ? ic(icon, 'sm') : '') + title + '</h2>' + link + '</div>' : '') + body + '</section>',
  empty: (icon, title, text, action = '') => '<div class="empty">' + ic(icon) + '<b>' + title + '</b><span class="small">' + text + '</span>' + action + '</div>',
  field: (label, input, cls = '') => '<label class="field ' + cls + '"><span>' + label + '</span>' + input + '</label>',
  input: (name, val = '', type = 'text', attrs = '') => '<input class="in" name="' + name + '" type="' + type + '" value="' + esc(val) + '" ' + attrs + '>',
  select: (name, opts, cur, attrs = '') => '<select class="in" name="' + name + '" ' + attrs + '>' + opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>',
  subjOpts: (cur, none = 'No subject') => [['', none]].concat((S.subjects || []).map(s => [s.id, s.name])),
  colors: (cur, name = 'color') => '<div class="colorpick">' + COLORS.map(c => '<button type="button" style="--c:' + c + '" class="' + (c === cur ? 'on' : '') + '" data-act="pickColor" data-name="' + name + '" data-c="' + c + '" aria-label="Color ' + c + '"></button>').join('') + '<input type="hidden" name="' + name + '" value="' + esc(cur) + '"></div>',
  prio: p => '<span class="prio ' + p + '">' + (p[0].toUpperCase() + p.slice(1)) + '</span>',
  due(t) {
    if (!t.due) return '<span class="due faint">No date</span>';
    const n = D.diff(t.due, D.today()); const cls = t.status !== 'done' && n < 0 ? 'late' : n <= 1 ? 'soon' : '';
    return '<span class="due ' + cls + '">' + D.rel(t.due) + (t.time ? ' · ' + D.t12(t.time) : '') + '</span>';
  },
  subjBadge: id => id ? '<span class="tag"><span class="dot" style="--c:' + subjColor(id) + ';margin-right:6px;width:6px;height:6px"></span>' + esc(subjCode(id) || subjName(id)) + '</span>' : ''
};
A.pickColor = el => { const p = el.parentElement; $$('button', p).forEach(b => b.classList.toggle('on', b === el)); p.querySelector('input').value = el.dataset.c; };
function formData(root) { const o = {}; $$('[name]', root).forEach(el => { if (el.type === 'checkbox') o[el.name] = el.checked; else if (el.type !== 'file') o[el.name] = el.value; }); return o; }

/* ---------------- charts ---------------- */
const Chart = {
  bars(data, { h = 160, hl = -1, unit = '' } = {}) {
    const max = Math.max(1, ...data.map(d => d.v));
    return '<div class="bars" style="--h:' + h + 'px">' + data.map((d, i) => '<div class="b ' + (i === hl || d.hl ? 'hl' : '') + '"><i data-v="' + esc(d.tip || (d.v + unit)) + '" style="height:' + Math.max(1.5, d.v / max * 100) + '%;' + (d.c ? 'background:' + d.c : '') + '"></i><span>' + esc(d.l) + '</span></div>').join('') + '</div>';
  },
  line(vals, { h = 180, labels = [], comp = null } = {}) {
    const W = 600, H = h, n = vals.length, max = Math.max(1, ...vals, ...(comp || [])) * 1.12;
    const x = i => n < 2 ? 0 : i / (n - 1) * W, y = v => H - v / max * H;
    const pts = vals.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1));
    const path = 'M' + pts.join('L'), area = path + 'L' + W + ',' + H + 'L0,' + H + 'Z';
    const grid = [0.25, 0.5, 0.75].map(f => '<line class="g" x1="0" x2="' + W + '" y1="' + H * f + '" y2="' + H * f + '" vector-effect="non-scaling-stroke"/>').join('');
    const cp = comp ? '<path class="ln2" d="M' + comp.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('L') + '"/>' : '';
    const lbl = labels.length ? '<div class="axis">' + labels.map(l => '<span>' + esc(l) + '</span>').join('') + '</div>' : '';
    return '<svg class="line-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="height:' + h + 'px" role="img" aria-label="Line chart"><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".22"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>' + grid + cp + '<path class="ar" d="' + area + '"/><path class="ln" d="' + path + '"/></svg>' + lbl;
  },
  donut(items, center = '') {
    const tot = sum(items.map(i => i.v)) || 1; let a = 0; const R = 54, CIRC = 2 * Math.PI * R;
    const segs = items.map(it => { const len = it.v / tot * CIRC; const s = '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="' + it.c + '" stroke-width="18" stroke-dasharray="' + Math.max(0, len - 2) + ' ' + CIRC + '" stroke-dashoffset="' + (-a) + '" transform="rotate(-90 70 70)"/>'; a += len; return s; }).join('');
    return '<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="Donut chart"><circle cx="70" cy="70" r="' + R + '" fill="none" stroke="var(--panel3)" stroke-width="18"/>' + segs + '<text x="70" y="68" text-anchor="middle" font-size="' + (String(center).length > 5 ? 15 : 20) + '" font-weight="600" fill="var(--ink)" font-family="var(--mono)">' + esc(center) + '</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="var(--ink3)">total</text></svg><div class="legend">' + items.map(it => '<div class="r"><span class="dot" style="--c:' + it.c + '"></span><span class="trunc">' + esc(it.l) + '</span><b>' + esc(it.t || it.v) + '</b></div>').join('') + '</div></div>';
  },
  heat(map, weeks = 26) {
    const end = D.today(); const start = D.add(D.monday(end), -7 * (weeks - 1)); let cells = '';
    const vals = Object.values(map); const max = Math.max(1, ...vals);
    for (let i = 0; i < weeks * 7; i++) { const d = D.add(start, i); const v = map[d] || 0; const l = d > end ? '' : v === 0 ? '' : 'l' + Math.min(4, Math.ceil(v / max * 4)); cells += '<i class="' + l + '" title="' + D.fmt(d) + ': ' + D.dur(v) + '"' + (d > end ? ' style="opacity:.25"' : '') + '></i>'; }
    return '<div class="heat">' + cells + '</div><div class="heat-legend">Less <i style="background:var(--panel3)"></i><i class="l1" style="background:color-mix(in srgb,var(--acc) 25%,var(--panel3))"></i><i style="background:color-mix(in srgb,var(--acc) 50%,var(--panel3))"></i><i style="background:color-mix(in srgb,var(--acc) 75%,var(--panel3))"></i><i style="background:var(--acc)"></i> More</div>';
  }
};

/* ---------------- markdown (escape first, then format) ---------------- */
function inlineMd(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => { const u = safeUrl(src.replace(/&amp;/g, '&')); return u ? '<img alt="' + alt + '" src="' + esc(u) + '">' : alt; })
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>').replace(/==([^=]+)==/g, '<mark>$1</mark>');
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + codes[i] + '</code>');
}
function md(src, opts = {}) {
  const lines = esc(src || '').split('\n'); let out = '', i = 0;
  const isTable = l => /^\s*\|.*\|\s*$/.test(l);
  while (i < lines.length) {
    let l = lines[i];
    if (/^```/.test(l)) { const lang = l.slice(3).trim(); let buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out += '<pre><code data-lang="' + lang + '">' + buf.join('\n') + '</code></pre>'; continue; }
    if (/^\$\$/.test(l.trim())) { let buf = [l.trim().slice(2)]; if (buf[0].endsWith('$$') && buf[0].length > 2) { out += '<div class="math">$$' + buf[0] + '</div>'; i++; continue; } i++; while (i < lines.length && !/\$\$\s*$/.test(lines[i])) buf.push(lines[i++]); buf.push((lines[i] || '').replace(/\$\$\s*$/, '')); i++; out += '<div class="math">$$' + buf.join('\n') + '$$</div>'; continue; }
    if (/^#{1,3}\s/.test(l)) { const n = l.match(/^#+/)[0].length; out += '<h' + n + '>' + inlineMd(l.slice(n + 1)) + '</h' + n + '>'; i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^&gt;\s?/.test(l)) { let buf = []; while (i < lines.length && /^&gt;\s?/.test(lines[i])) buf.push(lines[i++].replace(/^&gt;\s?/, '')); out += '<blockquote>' + inlineMd(buf.join('<br>')) + '</blockquote>'; continue; }
    if (isTable(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inlineMd(c.trim()));
      let h = cells(l); i += 2; let rows = []; while (i < lines.length && isTable(lines[i])) rows.push(cells(lines[i++]));
      out += '<table><thead><tr>' + h.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table>'; continue;
    }
    if (/^\s*([-*]|\d+\.)\s/.test(l)) {
      const ordered = /^\s*\d+\./.test(l); let items = '';
      while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*([-*]|\d+\.)\s/, ''); const t = raw.match(/^\[( |x|X)\]\s(.*)/);
        if (t) { const on = t[1] !== ' '; items += '<li class="task ' + (on ? 'done' : '') + '">' + (opts.interactive ? '<button class="chk ' + (on ? 'on' : '') + '" data-act="mdCheck" data-line="' + i + '" aria-label="Toggle item">' + ic('check') + '</button>' : '<span class="chk ' + (on ? 'on' : '') + '">' + ic('check') + '</span>') + '<span>' + inlineMd(t[2]) + '</span></li>'; }
        else items += '<li>' + inlineMd(raw) + '</li>';
        i++;
      }
      out += ordered ? '<ol>' + items + '</ol>' : '<ul>' + items + '</ul>'; continue;
    }
    if (!l.trim()) { i++; continue; }
    let buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|&gt;|\s*([-*]|\d+\.)\s|\$\$)/.test(lines[i]) && !isTable(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    out += '<p>' + inlineMd(buf.join('<br>')) + '</p>';
  }
  return out;
}
/* MathJax is loaded lazily, only when an equation is on screen */
let mjState = 0;
function typeset(root) {
  if (!root || !/\$/.test(root.textContent)) return;
  if (mjState === 2 && window.MathJax && MathJax.typesetPromise) { MathJax.typesetClear && MathJax.typesetClear([root]); MathJax.typesetPromise([root]).catch(() => { }); return; }
  if (mjState === 1) { UI._mjPending = root; return; }
  mjState = 1; UI._mjPending = root;
  window.MathJax = { tex: { inlineMath: [['$', '$']], displayMath: [['$$', '$$']] }, svg: { fontCache: 'global' }, startup: { typeset: false, ready() { MathJax.startup.defaultReady(); mjState = 2; const r = UI._mjPending; if (r && document.body.contains(r)) MathJax.typesetPromise([r]).catch(() => { }); } } };
  const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js'; s.async = true; s.onerror = () => { mjState = 3; }; document.head.appendChild(s);
}

/* ---------------- file helpers ---------------- */
function readFile(file, as = 'dataURL') { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; as === 'text' ? r.readAsText(file) : r.readAsDataURL(file); }); }
function pickFiles(accept = '*/*', multiple = true) {
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => res(Array.from(i.files || [])); i.click(); });
}
async function shrinkImage(file, max = 1200, q = .82) {
  const url = await readFile(file); if (!/^data:image\/(png|jpe?g|webp)/.test(url)) return url;
  return new Promise(res => { const im = new Image(); im.onload = () => { const s = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; im.onerror = () => res(url); im.src = url; });
}
/* Store a file: uploads to artifact assets when available, else keeps a small inline copy */
async function storeFile(file, meta = {}) {
  const rec = { id: uid(), name: file.name, size: file.size, type: file.type || 'application/octet-stream', added: D.today(), ...meta };
  try {
    const assets = CAP.assets;
    if (assets) { const r = await assets.upload(file); rec.url = r.url || ('/_blob/' + r.id); rec.assetId = r.id; }
  } catch (e) { /* fall back below */ }
  if (!rec.url) {
    if (/^image\//.test(rec.type)) rec.url = await shrinkImage(file, 1000, .78);
    else if (file.size <= 180 * 1024) rec.url = await readFile(file);
    else rec.local = true;
  }
  try { UI.blobs = UI.blobs || {}; UI.fileObjs = UI.fileObjs || {}; UI.blobs[rec.id] = URL.createObjectURL(file); UI.fileObjs[rec.id] = file; } catch (e) { }
  S.files.unshift(rec); Store.save('files');
  return rec;
}
const fileIcon = t => /image/.test(t) ? 'img' : /pdf/.test(t) ? 'pdf' : /audio/.test(t) ? 'mic' : 'file';
