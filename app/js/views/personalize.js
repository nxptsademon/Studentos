/* Personalization: theme engine (modes, colors, card style, radius, fonts, icons, transparency, shadows, effects),
   theme presets + custom themes (save / export / import / share), wallpapers, sidebar customization, home preferences */
'use strict';
const LOOK_DEFAULT = { sidebar: '', bgLight: '', bgDark: '', card: 'solid', radius: 14, font: 'Geist', icons: 'regular', iconSize: 18, transparency: 15, shadow: 'soft', effects: true };
const NAV_DEFAULT = () => ({ order: [], hidden: [], pinned: [], shortcuts: [], collapsed: false, width: 252, labels: true });
const HOME_DEFAULT = { start: 'dashboard', wall: 'none', wallDim: 25, wallBlur: 0, greeting: true, greetName: '', greetText: '', quotes: true, customQuotes: [], onlyCustom: false };
const FONTS = [['Geist', 'Geist'], ['Inter', 'Inter'], ['Manrope', 'Manrope'], ['DM Sans', 'DM Sans'], ['IBM Plex Sans', 'IBM Plex Sans'], ['Space Grotesk', 'Space Grotesk'], ['Nunito', 'Nunito'], ['Outfit', 'Outfit'], ['Lora', 'Lora (serif)'], ['Fraunces', 'Fraunces (serif)'], ['JetBrains Mono', 'JetBrains Mono'], ['system', 'System default']];
const WALLS = {
  none: ['None', ''],
  dawn: ['Dawn', 'linear-gradient(135deg,#ffd6a5 0%,#ffadad 45%,#bdb2ff 100%)'],
  ember: ['Ember', 'radial-gradient(circle at 80% 10%,#ff5b14 0,transparent 45%),radial-gradient(circle at 10% 90%,#7c2d12 0,transparent 50%),#120a07'],
  ocean: ['Ocean', 'linear-gradient(160deg,#0f2027 0%,#203a43 50%,#2c5364 100%)'],
  mint: ['Mint', 'linear-gradient(135deg,#d4fc79 0%,#96e6a1 100%)'],
  dusk: ['Dusk', 'linear-gradient(160deg,#2b1055 0%,#7597de 100%)'],
  paper: ['Paper', 'radial-gradient(circle at 1px 1px,rgba(0,0,0,.09) 1px,transparent 0) 0 0/18px 18px,#f6f5f2'],
  graphite: ['Graphite', 'radial-gradient(circle at 1px 1px,rgba(255,255,255,.08) 1px,transparent 0) 0 0/18px 18px,#0d0d0f'],
  peach: ['Peach', 'linear-gradient(120deg,#fccb90 0%,#d57eeb 100%)'],
  'anim-aurora': ['Aurora (animated)', 'linear-gradient(120deg,#0b1d3a,#123c69,#ac3b61,#ff5b14,#123c69,#0b1d3a)', true],
  'anim-sunset': ['Sunset (animated)', 'linear-gradient(120deg,#ff9a8b,#ff6a88,#ff99ac,#fcb69f,#ffecd2,#ff9a8b)', true],
  'anim-lagoon': ['Lagoon (animated)', 'linear-gradient(120deg,#00c6fb,#005bea,#43e97b,#38f9d7,#00c6fb)', true],
  'anim-calm': ['Calm (animated)', 'linear-gradient(120deg,#e0eafc,#cfdef3,#f5f7fa,#e0c3fc,#e0eafc)', true],
  image: ['Your image', '']
};
const THEME_PRESETS = [
  { id: 'studentos', name: 'StudentOS', look: { mode: 'system', accent: '#ff5b14', ...LOOK_DEFAULT } },
  { id: 'amoled', name: 'Midnight AMOLED', look: { mode: 'amoled', accent: '#ff6a2b', ...LOOK_DEFAULT, card: 'outline', shadow: 'none' } },
  { id: 'paper', name: 'Paper', look: { mode: 'light', accent: '#111111', ...LOOK_DEFAULT, bgLight: '#f6f5f2', card: 'outline', radius: 6, font: 'IBM Plex Sans', shadow: 'none', icons: 'thin' } },
  { id: 'nordic', name: 'Nordic', look: { mode: 'dark', accent: '#88c0d0', ...LOOK_DEFAULT, bgDark: '#2e3440', sidebar: '#272c36', radius: 10, font: 'Inter' } },
  { id: 'sunset', name: 'Sunset glass', look: { mode: 'light', accent: '#e11d74', ...LOOK_DEFAULT, card: 'glass', transparency: 35, radius: 20, font: 'Outfit', wall: 'anim-sunset' } },
  { id: 'forest', name: 'Forest', look: { mode: 'dark', accent: '#4ade80', ...LOOK_DEFAULT, bgDark: '#0c1410', sidebar: '#0f1a14', font: 'Manrope', icons: 'duotone' } },
  { id: 'ocean', name: 'Deep ocean', look: { mode: 'dark', accent: '#38bdf8', ...LOOK_DEFAULT, card: 'glass', transparency: 40, radius: 18, font: 'DM Sans', wall: 'ocean' } },
  { id: 'bold', name: 'Bold mono', look: { mode: 'light', accent: '#2563eb', ...LOOK_DEFAULT, card: 'elevated', radius: 4, font: 'Space Grotesk', icons: 'bold', shadow: 'strong' } }
];
function look() { return S.prefs.look; }
function isDarkMode() { const m = S.prefs.theme; if (m === 'dark' || m === 'amoled') return true; if (m === 'light') return false; const vt = document.documentElement.getAttribute('data-theme'); return vt ? vt === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
function hexLum(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return .5; const n = parseInt(m[1], 16); const c = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
const loadedFonts = new Set(['Geist']);
function loadFont(f) { if (!f || f === 'system' || loadedFonts.has(f)) return; loadedFonts.add(f); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;500;600;700&display=swap'; document.head.appendChild(l); }

/* the single place that turns preferences into CSS */
function applyTheme() {
  const p = S.prefs, L = p.look || LOOK_DEFAULT, H = p.home || HOME_DEFAULT, N = p.nav || NAV_DEFAULT(), root = document.documentElement, st = root.style;
  const dark = isDarkMode();
  root.classList.toggle('dark', dark); root.classList.toggle('amoled', p.theme === 'amoled');
  root.classList.toggle('calm', !!p.reduceMotion); root.classList.toggle('contrast', !!p.contrast);
  root.classList.toggle('noeffects', L.effects === false);
  root.dataset.card = L.card || 'solid'; root.dataset.shadow = L.shadow || 'soft'; root.dataset.icons = L.icons || 'regular';
  st.setProperty('--acc', p.accent || '#ff5b14');
  st.setProperty('--acc-ink', hexLum(p.accent) > .55 ? '#111' : '#fff');
  st.setProperty('--fs', (p.fontSize || 15) + 'px');
  const R = +L.radius; st.setProperty('--r', R + 'px'); st.setProperty('--r2', Math.round(R * .72) + 'px'); st.setProperty('--r3', Math.round(R * .57) + 'px');
  loadFont(L.font);
  if (L.font && L.font !== 'Geist') st.setProperty('--font', (L.font === 'system' ? '' : '"' + L.font + '",') + 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'); else st.removeProperty('--font');
  const bg = dark ? L.bgDark : L.bgLight; if (bg) st.setProperty('--bg', bg); else st.removeProperty('--bg');
  if (L.sidebar) { st.setProperty('--side-bg', L.sidebar); const lt = hexLum(L.sidebar) > .4; st.setProperty('--side-ink', lt ? '#18181b' : '#f4f4f5'); st.setProperty('--side-ink2', lt ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.62)'); st.setProperty('--side-hover', lt ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.08)'); root.classList.add('side-custom'); }
  else { ['--side-bg', '--side-ink', '--side-ink2', '--side-hover'].forEach(k => st.removeProperty(k)); root.classList.remove('side-custom'); }
  st.setProperty('--pa', (100 - (+L.transparency || 0)) + '%');
  st.setProperty('--nav-ic', (L.iconSize || 18) + 'px');
  st.setProperty('--side-w', (N.width || 252) + 'px');
  // wallpaper
  const w = H.wall || 'none'; let val = '';
  if (w === 'image') { const d = S.wallpaper && safeUrl(S.wallpaper.data); val = d ? 'url("' + d + '") center/cover no-repeat' : ''; }
  else if (WALLS[w]) val = WALLS[w][1];
  root.classList.toggle('has-wall', !!val); root.classList.toggle('wall-anim', !!(WALLS[w] && WALLS[w][2]));
  if (val) { st.setProperty('--wall', val); st.setProperty('--wall-dim', (H.wallDim || 0) / 100); st.setProperty('--wall-blur', (H.wallBlur || 0) + 'px'); } else st.removeProperty('--wall');
  const app = $('#app'); if (app) app.classList.toggle('collapsed', !!N.collapsed);
}
function currentThemeObj(name) { const p = S.prefs, H = p.home; return { name: name || 'My theme', look: { mode: p.theme, accent: p.accent, fontSize: p.fontSize, ...p.look, wall: H.wall === 'image' ? 'none' : H.wall, wallDim: H.wallDim } }; }
function applyThemeObj(t) {
  const L = t.look || {}; const p = S.prefs;
  if (L.mode) p.theme = L.mode; if (L.accent) p.accent = L.accent; if (L.fontSize) p.fontSize = L.fontSize;
  p.look = Object.assign({}, LOOK_DEFAULT, pick(L, Object.keys(LOOK_DEFAULT)));
  if (L.wall && WALLS[L.wall] && L.wall !== 'image') p.home.wall = L.wall; else if (L.wall === 'none' || !L.wall) { if (p.home.wall !== 'image') p.home.wall = 'none'; }
  if (L.wallDim != null) p.home.wallDim = +L.wallDim;
  p.activeTheme = t.id || ''; Store.save('prefs'); applyTheme();
}
function pick(o, keys) { const r = {}; keys.forEach(k => { if (o[k] !== undefined) r[k] = o[k]; }); return r; }
function sanitizeTheme(o) {
  if (!o || typeof o !== 'object' || !o.look || typeof o.look !== 'object') return null; const L = o.look; const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '';
  return { id: 't' + uid(), name: String(o.name || 'Imported theme').slice(0, 40), look: { mode: ['system', 'light', 'dark', 'amoled'].includes(L.mode) ? L.mode : 'system', accent: hex(L.accent) || '#ff5b14', fontSize: clamp(+L.fontSize || 15, 12, 20), sidebar: hex(L.sidebar), bgLight: hex(L.bgLight), bgDark: hex(L.bgDark), card: ['solid', 'outline', 'glass', 'elevated'].includes(L.card) ? L.card : 'solid', radius: clamp(+L.radius || 14, 0, 28), font: FONTS.some(f => f[0] === L.font) ? L.font : 'Geist', icons: ['thin', 'regular', 'bold', 'duotone'].includes(L.icons) ? L.icons : 'regular', iconSize: clamp(+L.iconSize || 18, 14, 24), transparency: clamp(+L.transparency || 0, 0, 70), shadow: ['none', 'soft', 'strong'].includes(L.shadow) ? L.shadow : 'soft', effects: L.effects !== false, wall: WALLS[L.wall] && L.wall !== 'image' ? L.wall : 'none', wallDim: clamp(+L.wallDim || 0, 0, 80) } };
}
const themeCode = t => 'SOSTHEME:' + btoa(unescape(encodeURIComponent(JSON.stringify({ name: t.name, look: t.look }))));
function parseThemeText(txt) { txt = String(txt || '').trim(); try { if (txt.startsWith('SOSTHEME:')) return sanitizeTheme(JSON.parse(decodeURIComponent(escape(atob(txt.slice(9)))))); return sanitizeTheme(JSON.parse(txt)); } catch (e) { return null; } }
function themeSwatch(t) { const L = t.look; const dk = L.mode === 'dark' || L.mode === 'amoled'; const bg = (dk ? L.bgDark : L.bgLight) || (L.mode === 'amoled' ? '#000' : dk ? '#09090b' : '#f4f4f5'); const panel = L.mode === 'amoled' ? '#000' : dk ? '#18181b' : '#fff'; const side = L.sidebar || panel; const wall = L.wall && WALLS[L.wall] ? WALLS[L.wall][1] : ''; return '<div class="tswatch" style="background:' + esc(wall || bg) + ';border-radius:' + Math.min(14, L.radius) + 'px"><i style="background:' + esc(side) + '"></i><b style="background:' + esc(panel) + ';border-radius:' + Math.min(8, L.radius / 2) + 'px' + (L.card === 'outline' ? ';background:transparent;border:1px solid ' + (dk ? '#333' : '#ccc') : '') + '"><span style="background:' + esc(L.accent) + '"></span></b><b style="background:' + esc(panel) + ';border-radius:' + Math.min(8, L.radius / 2) + 'px' + (L.card === 'outline' ? ';background:transparent;border:1px solid ' + (dk ? '#333' : '#ccc') : '') + '"></b></div>'; }

/* ---------------- settings panes ---------------- */
const prow = (title, sub, ctl) => '<div class="pref"><div><div class="t">' + title + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div><div class="row wrap" style="flex:none;justify-content:flex-end">' + ctl + '</div></div>';
const segL = (items, cur, act, key) => '<div class="seg">' + items.map(([v, l, i]) => '<button class="' + (String(v) === String(cur) ? 'on' : '') + '" data-act="' + act + '" data-k="' + key + '" data-v="' + v + '">' + (i ? ic(i, 'sm') : '') + l + '</button>').join('') + '</div>';
const colorIn = (key, val, label) => '<label class="row gap6 small"><input type="color" value="' + esc(val || '#888888') + '" data-ch="lookColor" data-k="' + key + '" aria-label="' + label + '" class="cpick">' + (val ? '<button class="btn ghost sm" data-act="lookClear" data-k="' + key + '">Reset</button>' : '<span class="faint">Default</span>') + '</label>';
const rangeIn = (key, val, min, max, step, unit, act = 'lookRange') => '<div class="row" style="width:230px"><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-in="' + act + '" data-k="' + key + '" aria-label="' + key + '"><span class="mono small" style="width:46px;text-align:right" id="rv-' + key + '">' + val + unit + '</span></div>';
const PERSONAL = {
  appearance() {
    const p = S.prefs, L = p.look;
    return C.card('Mode', 'sun', prow('Color mode', 'System follows your device or the Claude app. AMOLED uses true black.', segL([['system', 'System', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['amoled', 'AMOLED', 'moon']], p.theme, 'setMode', 'theme'))) + '<div style="height:16px"></div>' +
      C.card('Colors', 'gauge', prow('Accent color', 'Highlights, focus ring and progress.', '<div class="colorpick">' + ACCENTS.map(([c, n]) => '<button style="--c:' + c + '" class="' + (p.accent === c ? 'on' : '') + '" data-act="setAccent" data-c="' + c + '" aria-label="' + n + '" title="' + n + '"></button>').join('') + '<input type="color" class="cpick" value="' + esc(p.accent) + '" data-ch="setAccentCustom" aria-label="Custom accent"></div>') +
        prow('Sidebar color', 'Text color adjusts automatically for contrast.', colorIn('sidebar', L.sidebar, 'Sidebar color')) +
        prow('Background color', 'Set separately for light and dark mode — editing ' + (isDarkMode() ? 'dark' : 'light') + ' now.', colorIn(isDarkMode() ? 'bgDark' : 'bgLight', isDarkMode() ? L.bgDark : L.bgLight, 'Background color'))) + '<div style="height:16px"></div>' +
      C.card('Surfaces', 'layout', prow('Card style', '', segL([['solid', 'Solid'], ['outline', 'Outline'], ['glass', 'Glass'], ['elevated', 'Elevated']], L.card, 'lookSet', 'card')) +
        prow('Corner radius', '', rangeIn('radius', L.radius, 0, 28, 1, 'px')) +
        prow('Transparency', 'Sidebar, top bar and glass cards. Most visible with a wallpaper.', rangeIn('transparency', L.transparency, 0, 70, 5, '%')) +
        prow('Shadows', '', segL([['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong']], L.shadow, 'lookSet', 'shadow')) +
        prow('Window effects', 'Background blur behind the top bar, menus and dialogs.', C.sw(L.effects !== false, 'lookToggle', 'data-k="effects"', 'Window effects'))) + '<div style="height:16px"></div>' +
      C.card('Type & icons', 'pen', prow('Font family', '', C.select('font', FONTS, L.font, 'data-ch="lookFont" style="width:200px"')) + prow('Font size', '', rangeIn('fontSize', p.fontSize || 15, 13, 19, 1, 'px', 'lookFontSize')) +
        prow('Icon style', '', segL([['thin', 'Thin'], ['regular', 'Regular'], ['bold', 'Bold'], ['duotone', 'Duotone']], L.icons, 'lookSet', 'icons')) + prow('Sidebar icon size', '', rangeIn('iconSize', L.iconSize, 14, 24, 1, 'px')) +
        '<div class="row wrap" style="padding:12px 0 2px;gap:14px;color:var(--ink2)">' + ['home', 'tasks', 'timer', 'note', 'layers', 'spark', 'chart', 'trophy', 'cal'].map(i => ic(i, 'lg')).join('') + '</div>');
  },
  themes() {
    const p = S.prefs, mine = p.themes || [];
    const tile = (t, custom) => '<div class="ttile ' + (p.activeTheme === t.id ? 'on' : '') + '">' + themeSwatch(t) + '<div class="row sb" style="padding:10px 12px"><b class="small trunc">' + esc(t.name) + '</b><div class="row gap4">' + (custom ? C.ibtn('copy', 'themeShare', 'Copy share code', 'data-id="' + t.id + '"') + C.ibtn('trash', 'themeDel', 'Delete theme', 'data-id="' + t.id + '"') : '') + '<button class="btn sm ' + (p.activeTheme === t.id ? 'pri' : '') + '" data-act="themeApply" data-id="' + t.id + '">' + (p.activeTheme === t.id ? 'Active' : 'Apply') + '</button></div></div></div>';
    return C.card('Theme presets', 'sun', '<div class="tgrid">' + THEME_PRESETS.map(t => tile(t, false)).join('') + '</div>') + '<div style="height:16px"></div>' +
      C.card('Your themes', 'star', (mine.length ? '<div class="tgrid">' + mine.map(t => tile(t, true)).join('') + '</div>' : '<p class="muted small">Tweak anything in Appearance or Home, then save it here as your own theme.</p>') +
        '<div class="row wrap" style="margin-top:14px">' + C.btn('Save current look as theme', 'themeSave', 'pri sm', 'plus') + C.btn('Import theme', 'themeImport', 'sm', 'ul') + C.btn('Export all', 'themeExport', 'sm', 'dl') + '</div><p class="faint tiny" style="margin-top:10px">Share a theme by copying its code — anyone can paste it into Import. Uploaded wallpaper images stay private and aren’t included.</p>');
  },
  sidebar() {
    const N = S.prefs.nav, L = S.prefs.look;
    const groups = NAV.map(([g, items]) => '<div style="margin-bottom:10px"><div class="faint tiny" style="margin:6px 0">' + g + '</div><div class="navlist" data-group="' + g + '">' + sortedGroup(items).map(([r, l, i]) => { const hid = N.hidden.includes(r), pin = N.pinned.includes(r), lockd = r === 'prefs'; return '<div class="navrow' + (hid ? ' off' : '') + '" draggable="true" data-route="' + r + '"><span class="grip" aria-hidden="true">' + ic('grip', 'sm') + '</span>' + ic(i, 'sm') + '<span class="sp">' + l + '</span>' + C.ibtn('pin', 'navPin', pin ? 'Unpin' : 'Pin to top', 'data-r="' + r + '"', pin ? 'on-acc' : '') + C.ibtn('left', 'navMove', 'Move up', 'data-r="' + r + '" data-d="-1" style="transform:rotate(90deg)"') + C.ibtn('left', 'navMove', 'Move down', 'data-r="' + r + '" data-d="1" style="transform:rotate(-90deg)"') + (lockd ? '<span style="width:32px"></span>' : C.ibtn(hid ? 'eye' : 'eye', 'navHide', hid ? 'Show page' : 'Hide page', 'data-r="' + r + '"', hid ? '' : 'on-acc')) + '</div>'; }).join('') + '</div></div>').join('');
    const scs = N.shortcuts.map(s => '<div class="navrow"><span>' + ic(s.icon || 'zap', 'sm') + '</span><span class="sp trunc">' + esc(s.label) + ' <span class="faint tiny">' + (s.kind === 'url' ? esc(s.value.replace(/^https:\/\//, '').split('/')[0]) : esc((SC_ACTIONS.find(a => a[0] === s.value) || [0, s.value])[1])) + '</span></span>' + C.ibtn('trash', 'scDel', 'Remove shortcut', 'data-id="' + s.id + '"') + '</div>').join('');
    return C.card('Sidebar', 'layout', prow('Collapse sidebar', 'Show icons only. Hover an icon for its name.', C.sw(N.collapsed, 'navToggle', 'data-k="collapsed"', 'Collapse sidebar')) + prow('Sidebar width', '', rangeIn('width', N.width, 200, 340, 4, 'px', 'navWidth')) + prow('Icon size', '', rangeIn('iconSize', L.iconSize, 14, 24, 1, 'px')) + prow('Section labels', '', C.sw(N.labels !== false, 'navToggle', 'data-k="labels"', 'Section labels')) + prow('Reset sidebar', 'Restore the original order and show every page.', C.btn('Reset', 'navReset', 'sm', 'reset'))) + '<div style="height:16px"></div>' +
      C.card('Pages', 'list', '<p class="muted small" style="margin-bottom:10px">Drag to reorder, pin favorites to the top, or hide pages you don’t use.</p>' + groups) + '<div style="height:16px"></div>' +
      C.card('Shortcuts', 'zap', (scs ? '<div class="col gap4" style="margin-bottom:12px">' + scs + '</div>' : '<p class="muted small" style="margin-bottom:12px">Add one-click actions or links to the sidebar.</p>') + '<form class="row wrap" data-form="scAdd"><input class="in" name="label" placeholder="Label" required style="flex:1 1 130px">' + C.select('value', SC_ACTIONS.map(a => [a[0], a[1]]).concat([['url', 'Web link…']]), 'newTask', 'style="flex:1 1 160px" data-ch="scKind"') + '<input class="in" name="url" placeholder="https://…" style="flex:2 1 180px;display:none" id="scUrl"><button class="btn" type="submit">' + ic('plus', 'sm') + 'Add</button></form>');
  },
  home() {
    const H = S.prefs.home;
    const wallTile = k => { const [n, css, anim] = WALLS[k]; const img = k === 'image' && S.wallpaper && safeUrl(S.wallpaper.data); return '<button class="wtile ' + (H.wall === k ? 'on' : '') + (anim ? ' anim' : '') + '" data-act="setWall" data-v="' + k + '" style="' + (k === 'none' ? 'background:var(--panel2)' : k === 'image' ? (img ? 'background:url(&quot;' + esc(img) + '&quot;) center/cover' : 'background:var(--panel2)') : 'background:' + esc(css)) + '"><span>' + (k === 'image' && !img ? ic('ul', 'sm') + ' ' : '') + esc(n) + '</span></button>'; };
    return C.card('Startup', 'home', prow('Default page on startup', 'Opens when you visit StudentOS without a specific page.', C.select('start', ROUTES.map(r => [r, V[r].title]), H.start, 'data-ch="homeSet" data-k="start" style="width:200px"'))) + '<div style="height:16px"></div>' +
      C.card('Wallpaper', 'img', '<div class="wgrid">' + Object.keys(WALLS).map(wallTile).join('') + '</div><div class="row wrap" style="margin-top:12px">' + C.btn(S.wallpaper && S.wallpaper.data ? 'Replace image' : 'Upload image', 'wallUpload', 'sm', 'ul') + (S.wallpaper && S.wallpaper.data ? C.btn('Remove image', 'wallRemove', 'sm danger', 'trash') : '') + '</div>' + (H.wall !== 'none' ? prow('Dim', 'Darkens the wallpaper so text stays readable.', rangeIn('wallDim', H.wallDim, 0, 80, 5, '%', 'homeRange')) + prow('Blur', '', rangeIn('wallBlur', H.wallBlur, 0, 30, 2, 'px', 'homeRange')) : '') + '<p class="faint tiny" style="margin-top:8px">Animated wallpapers pause when “Reduce motion” is on.</p>') + '<div style="height:16px"></div>' +
      C.card('Greeting', 'user', prow('Daily greeting', 'Shown at the top of your dashboard.', C.sw(H.greeting !== false, 'homeToggle', 'data-k="greeting"', 'Daily greeting')) + prow('Call me', 'Defaults to your first name.', '<input class="in" style="width:200px" value="' + esc(H.greetName) + '" placeholder="' + esc(S.profile.name.split(' ')[0]) + '" data-ch="homeSet" data-k="greetName" aria-label="Greeting name">') + prow('Custom greeting', 'Use {name} for your name and {time} for morning/afternoon/evening. Leave empty for the default.', '<input class="in" style="width:260px" value="' + esc(H.greetText) + '" placeholder="Good {time}, {name}." data-ch="homeSet" data-k="greetText" aria-label="Custom greeting">')) + '<div style="height:16px"></div>' +
      C.card('Inspirational quotes', 'bulb', prow('Show a daily quote', '', C.sw(H.quotes !== false, 'homeToggle', 'data-k="quotes"', 'Daily quote')) + prow('Only my quotes', 'Use just your own list.', C.sw(!!H.onlyCustom, 'homeToggle', 'data-k="onlyCustom"', 'Only my quotes')) + '<label class="field" style="margin-top:10px"><span>Your quotes — one per line, add “— Author” at the end</span><textarea class="in" data-ch="homeQuotes" placeholder="Done is better than perfect. — Sheryl Sandberg">' + esc(H.customQuotes.map(q => q[1] ? q[0] + ' — ' + q[1] : q[0]).join('\n')) + '</textarea></label>');
  }
};
function sortedGroup(items) { const o = S.prefs.nav.order; return items.slice().sort((a, b) => { const ia = o.indexOf(a[0]), ib = o.indexOf(b[0]); return (ia < 0 ? 999 + ROUTES.indexOf(a[0]) : ia) - (ib < 0 ? 999 + ROUTES.indexOf(b[0]) : ib); }); }
const SC_ACTIONS = [['newTask', 'New task', 'plus'], ['newNote', 'New note', 'note'], ['newReminder', 'New reminder', 'bell'], ['newEvent', 'New event', 'cal'], ['newBlock', 'New study block', 'planner'], ['startFocus', 'Start focus', 'play'], ['studyAllDue', 'Review due cards', 'brain'], ['openSearch', 'Search', 'search'], ['toggleTheme', 'Toggle dark mode', 'moon']];

/* ---------------- actions ---------------- */
const saveLook = () => { S.prefs.activeTheme = ''; Store.save('prefs'); applyTheme(); };
A.setMode = el => { S.prefs.theme = el.dataset.v; saveLook(); rerender(); };
A.lookSet = el => { S.prefs.look[el.dataset.k] = el.dataset.v; saveLook(); rerender(); };
A.lookToggle = el => { const k = el.dataset.k; S.prefs.look[k] = S.prefs.look[k] === false; saveLook(); rerender(); };
A.lookColor = el => { S.prefs.look[el.dataset.k] = el.value; saveLook(); rerender(); };
A.lookClear = el => { S.prefs.look[el.dataset.k] = ''; saveLook(); rerender(); };
A.lookRange = el => { S.prefs.look[el.dataset.k] = +el.value; const l = $('#rv-' + el.dataset.k); if (l) l.textContent = el.value + (el.dataset.k === 'transparency' ? '%' : 'px'); applyTheme(); saveLookSoon(); };
const saveLookSoon = debounce(() => { S.prefs.activeTheme = ''; Store.save('prefs'); }, 500);
A.lookFont = el => { S.prefs.look.font = el.value; saveLook(); };
A.lookFontSize = el => { S.prefs.fontSize = +el.value; const l = $('#rv-fontSize'); if (l) l.textContent = el.value + 'px'; applyTheme(); saveLookSoon(); };
const allThemes = () => THEME_PRESETS.concat(S.prefs.themes || []);
A.themeApply = el => { const t = allThemes().find(x => x.id === el.dataset.id); if (t) { applyThemeObj(t); toast('Theme applied', t.name, 'sun', 2000); rerender(); } };
A.themeSave = () => modal('Save theme', '<form id="tsf" data-form="themeSaveGo">' + C.field('Theme name', C.input('name', '', 'text', 'required autofocus placeholder="e.g. Exam week"')) + '</form>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="tsf">Save</button>');
A.themeSaveGo = form => { const t = sanitizeTheme(currentThemeObj(formData(form).name)); S.prefs.themes = (S.prefs.themes || []).concat(t); S.prefs.activeTheme = t.id; Store.save('prefs'); closeModal(); toast('Theme saved', t.name, 'star'); rerender(); };
A.themeDel = el => { S.prefs.themes = S.prefs.themes.filter(t => t.id !== el.dataset.id); if (S.prefs.activeTheme === el.dataset.id) S.prefs.activeTheme = ''; Store.save('prefs'); rerender(); };
A.themeShare = el => { const t = S.prefs.themes.find(x => x.id === el.dataset.id); copy(themeCode(t), 'theme code'); };
A.themeExport = () => { const txt = JSON.stringify({ app: 'StudentOS', themes: (S.prefs.themes || []).concat([sanitizeTheme(currentThemeObj('Current look'))]).map(t => ({ name: t.name, look: t.look })) }, null, 1); CAP.downloads ? dl('studentos-themes.json', txt, 'application/json') : copy(txt, 'themes JSON'); };
A.themeImport = () => modal('Import theme', '<form id="tif" data-form="themeImportGo"><textarea class="in mono" name="t" style="min-height:160px;font-size:12px" placeholder="Paste a SOSTHEME: code or theme JSON" autofocus></textarea></form>', '<button class="btn" data-act="themeImportFile">' + ic('ul', 'sm') + 'From file</button><span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="tif">Import</button>');
function importThemes(txt) {
  let list = []; try { const o = JSON.parse(txt); if (o && Array.isArray(o.themes)) list = o.themes.map(sanitizeTheme).filter(Boolean); } catch (e) { }
  if (!list.length) { const t = parseThemeText(txt); if (t) list = [t]; }
  if (!list.length) return toast('That isn’t a StudentOS theme', 'Paste a SOSTHEME: code or exported theme JSON.', 'info');
  S.prefs.themes = (S.prefs.themes || []).concat(list); applyThemeObj(list[list.length - 1]); closeModal(); toast('Imported ' + plural(list.length, 'theme'), list.map(t => t.name).join(', '), 'sun'); rerender();
}
A.themeImportGo = form => importThemes(formData(form).t);
A.themeImportFile = async () => { const [f] = await pickFiles('.json,.txt', false); if (f) importThemes(await readFile(f, 'text')); };
// sidebar
const saveNav = () => { Store.save('prefs'); applyTheme(); rerender(); };
A.navToggle = el => { S.prefs.nav[el.dataset.k] = !el.classList.contains('on'); saveNav(); };
A.navWidth = el => { S.prefs.nav.width = +el.value; const l = $('#rv-width'); if (l) l.textContent = el.value + 'px'; applyTheme(); saveLookSoon(); };
A.navCollapse = () => { S.prefs.nav.collapsed = !S.prefs.nav.collapsed; Store.save('prefs'); applyTheme(); render(); };
A.navPin = el => { const N = S.prefs.nav, r = el.dataset.r; N.pinned = N.pinned.includes(r) ? N.pinned.filter(x => x !== r) : N.pinned.concat(r); saveNav(); };
A.navHide = el => { const N = S.prefs.nav, r = el.dataset.r; if (r === 'prefs') return; N.hidden = N.hidden.includes(r) ? N.hidden.filter(x => x !== r) : N.hidden.concat(r); saveNav(); };
A.navMove = el => { const r = el.dataset.r, d = +el.dataset.d; const grp = NAV.find(g => g[1].some(i => i[0] === r)); const ids = sortedGroup(grp[1]).map(i => i[0]); const i = ids.indexOf(r), j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; S.prefs.nav.order = navOrderFull2(ids); saveNav(); };
function navOrderFull2(changedGroup) { return NAV.flatMap(([, items]) => { const g = items.map(i => i[0]); return g.includes(changedGroup[0]) ? changedGroup : sortedGroup(items).map(i => i[0]); }); }
A.navReset = () => { S.prefs.nav = Object.assign(NAV_DEFAULT(), { shortcuts: S.prefs.nav.shortcuts }); saveNav(); };
A.scKind = el => { const u = $('#scUrl'); if (u) { u.style.display = el.value === 'url' ? '' : 'none'; u.required = el.value === 'url'; } };
A.scAdd = form => { const f = formData(form); const s = { id: uid(), label: f.label.trim().slice(0, 30) }; if (f.value === 'url') { if (!/^https:\/\//.test(f.url.trim())) return toast('Links must start with https://'); Object.assign(s, { kind: 'url', value: f.url.trim(), icon: 'link' }); } else { const a = SC_ACTIONS.find(x => x[0] === f.value); Object.assign(s, { kind: 'action', value: f.value, icon: a ? a[2] : 'zap' }); } S.prefs.nav.shortcuts.push(s); saveNav(); };
A.scDel = el => { S.prefs.nav.shortcuts = S.prefs.nav.shortcuts.filter(s => s.id !== el.dataset.id); saveNav(); };
A.runShortcut = el => { const s = S.prefs.nav.shortcuts.find(x => x.id === el.dataset.id); if (s && s.kind === 'action' && A[s.value]) A[s.value](el); };
function bindNavDrag(root) {
  let dragR = null;
  root.addEventListener('dragstart', e => { const r = e.target.closest('.navrow[data-route]'); if (!r) return; dragR = r.dataset.route; r.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', dragR); } catch (x) { } });
  root.addEventListener('dragend', e => { const r = e.target.closest('.navrow'); r && r.classList.remove('dragging'); });
  root.addEventListener('dragover', e => { const r = e.target.closest('.navrow[data-route]'); if (!r || !dragR) return; const g1 = r.parentElement, src = root.querySelector('[data-route="' + dragR + '"]'); if (!src || src.parentElement !== g1) return; e.preventDefault(); const b = r.getBoundingClientRect(); g1.insertBefore(src, e.clientY < b.top + b.height / 2 ? r : r.nextSibling); });
  root.addEventListener('drop', e => { if (!dragR) return; e.preventDefault(); const src = root.querySelector('[data-route="' + dragR + '"]'); const ids = $$('.navrow[data-route]', src.parentElement).map(x => x.dataset.route); S.prefs.nav.order = navOrderFull2(ids); dragR = null; saveNav(); });
}
// home
A.homeSet = el => { S.prefs.home[el.dataset.k] = el.value; Store.save('prefs'); };
A.homeToggle = el => { const k = el.dataset.k; S.prefs.home[k] = !el.classList.contains('on'); Store.save('prefs'); rerender(); };
A.homeRange = el => { S.prefs.home[el.dataset.k] = +el.value; const l = $('#rv-' + el.dataset.k); if (l) l.textContent = el.value + (el.dataset.k === 'wallDim' ? '%' : 'px'); applyTheme(); saveLookSoon(); };
A.homeQuotes = el => { S.prefs.home.customQuotes = el.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.split(/\s[—–-]\s(?=[^—–-]+$)/); return m.length > 1 ? [m[0].replace(/^["“]|["”]$/g, ''), m[1]] : [l.replace(/^["“]|["”]$/g, ''), '']; }); Store.save('prefs'); toast('Quotes saved', plural(S.prefs.home.customQuotes.length, 'quote'), 'bulb', 1800); };
A.setWall = async el => { const v = el.dataset.v; if (v === 'image' && !(S.wallpaper && S.wallpaper.data)) return A.wallUpload(); S.prefs.home.wall = v; if (v !== 'none' && S.prefs.home.wallDim == null) S.prefs.home.wallDim = 25; S.prefs.activeTheme = ''; Store.save('prefs'); applyTheme(); rerender(); };
A.wallUpload = async () => { const [f] = await pickFiles('image/*', false); if (!f) return; let d = await shrinkImage(f, 1600, .72); if (d.length > 230000) d = await shrinkImage(f, 1200, .6); S.wallpaper = { data: d, name: f.name }; S.prefs.home.wall = 'image'; Store.save('wallpaper', 'prefs'); applyTheme(); toast('Wallpaper set', f.name, 'img'); rerender(); };
A.wallRemove = () => { S.wallpaper = { data: '' }; if (S.prefs.home.wall === 'image') S.prefs.home.wall = 'none'; Store.save('wallpaper', 'prefs'); applyTheme(); rerender(); };
function greetingText() {
  const H = S.prefs.home, h = new Date().getHours(); const time = h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  const name = (H.greetName || S.profile.name.split(' ')[0] || '').trim();
  if (H.greetText) return H.greetText.replace(/\{name\}/g, name).replace(/\{time\}/g, time);
  return (h < 5 ? 'Late night' : 'Good ' + time) + (name ? ', ' + name : '') + '.';
}
function todaysQuote() { const H = S.prefs.home; const pool = (H.onlyCustom && H.customQuotes.length ? [] : QUOTES).concat(H.customQuotes || []); return pool.length ? pool[Math.abs(hashStr(D.today())) % pool.length] : null; }
