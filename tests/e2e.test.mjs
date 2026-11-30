// End-to-end tests: run the real app in headless Chromium.
//   npm test                       (uses Playwright's bundled Chromium)
//   CHROME_PATH=/path/to/chrome npm test
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';

const PORT = 8790;
const BASE = `http://127.0.0.1:${PORT}/index.html`;
const sample = f => fileURLToPath(new URL('../samples/' + f, import.meta.url));
let server, browser, page, errors;

before(async () => {
  server = await startServer({ port: PORT });
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
});
after(async () => { await browser?.close(); server?.close(); });
beforeEach(async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page = await ctx.newPage(); errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); // the app must work offline
  await page.goto(BASE + '#dashboard');
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector('#nav a');
});
const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(250); };
const ev = (fn, arg) => page.evaluate(fn, arg);

test('every page renders without script errors', async () => {
  const routes = await ev(() => ROUTES);
  assert.ok(routes.length >= 17);
  for (const r of routes) { await go(r); assert.ok(await page.locator('#view h1, #view .hello-main, #view .page-head').count(), 'no heading on ' + r); }
  assert.deepEqual(errors, []);
});

test('tasks can be created, completed and undone with Ctrl+Z', async () => {
  await go('tasks');
  await page.click('.page-head [data-act=newTask]');
  await page.waitForSelector('#tform');
  await page.fill('#tform [name=title]', 'Write lab conclusion');
  await page.click('button[form=tform]');
  await page.waitForFunction(() => S.tasks.some(t => t.title === 'Write lab conclusion'));
  await page.waitForTimeout(50);
  await ev(() => { const t = S.tasks.find(t => t.title === 'Write lab conclusion'); setStatus(t, 'done'); });
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  assert.equal(await ev(() => S.tasks.find(t => t.title === 'Write lab conclusion').status), 'todo');
  assert.deepEqual(errors, []);
});

test('theme changes undo one step at a time', async () => {
  await go('prefs');
  await page.click('[data-act=setMode][data-v=dark]');
  assert.ok(await ev(() => document.documentElement.classList.contains('dark')));
  await page.click('#undoBtn'); await page.waitForTimeout(200);
  assert.equal(await ev(() => document.documentElement.classList.contains('dark')), false);
});

test('timetable XLSX: invalid files are rejected with row-level errors', async () => {
  await go('timetable');
  page.once('filechooser', fc => fc.setFiles(sample('timetable-invalid-example.xlsx')));
  await page.click('[data-act=ttImport]');
  await page.waitForSelector('.errlist li');
  const text = await page.locator('.errlist').innerText();
  assert.match(text, /Row 2: Day “Mnday”/);
  assert.match(text, /clashes with row/);
  assert.equal(await ev(() => S.timetable.lessons.some(l => l.src === 'xlsx')), false);
});

test('timetable XLSX: preview, duplicate detection, import and undo', async () => {
  await go('timetable');
  const before = await ev(() => S.timetable.lessons.length);
  page.once('filechooser', fc => fc.setFiles(sample('timetable-example.xlsx')));
  await page.click('[data-act=ttImport]');
  await page.waitForSelector('.ttprev');
  await page.click('[data-act=ttImportGo]'); await page.waitForTimeout(200);
  const afterImport = await ev(() => S.timetable.lessons.length);
  assert.ok(afterImport > before);
  // importing the same file again finds only duplicates or clashes
  page.once('filechooser', fc => fc.setFiles(sample('timetable-example.xlsx')));
  await page.click('[data-act=ttImport]'); await page.waitForSelector('.ttprev');
  assert.equal(await ev(() => UI.ttImp.plan.filter(p => p.status === 'new').length), 0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  assert.equal(await ev(() => S.timetable.lessons.length), before);
});

test('template download is a valid workbook with the strict columns', async () => {
  await go('timetable');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=ttTemplate]')]);
  const buf = await (await dl.createReadStream()).toArray().then(c => Buffer.concat(c));
  const header = await ev(async b64 => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const sh = await XLSX.read(bin.buffer); return sh[0].rows[0]; }, buf.toString('base64'));
  assert.deepEqual(header, ['Day', 'Period', 'Start Time', 'End Time', 'Subject', 'Teacher', 'Room', 'Week Type', 'Notes']);
});

test('quick add links a task to the right class period', async () => {
  await go('timetable');
  const r = await ev(() => { const d = D.add(D.today(), 1); const l = lessonsOn(d)[0]; if (!l) return null; const p = parseLessonTask(subjName(l.subject) + ', tomorrow, lesson ' + l.period + ': Problem set'); return { want: l.id, got: p.lesson && p.lesson.id, title: p.title }; });
  if (r) { assert.equal(r.got, r.want); assert.equal(r.title, 'Problem set'); }
});

test('moving a lesson carries its linked tasks; deleting asks what to do', async () => {
  const id = await ev(() => { const l = S.timetable.lessons[0]; const d = lessonDate(l, D.today()); S.tasks.unshift({ id: 'tx', title: 'Linked', description: '', due: d, time: l.start, priority: 'medium', difficulty: 'medium', subject: l.subject, category: 'Homework', estimate: 30, repeat: 'none', tags: [], attachments: [], progress: 0, checklist: [], subtasks: [], status: 'todo', archived: false, created: D.today(), color: '', lesson: { id: l.id, date: d } }); Store.save('tasks'); return l.id; });
  await go('timetable');
  await ev(id => { const l = lessonById(id); const old = { ...l }; l.day = l.day === 5 ? 4 : 5; carryTasks(l, old); }, id);
  assert.equal(await ev(() => D.dow(S.tasks.find(t => t.id === 'tx').due)), await ev(id => lessonById(id).day, id));
  await ev(id => A.editLesson({ dataset: { id } }), id);
  await page.click('[data-act=delLesson]');
  await page.waitForSelector('#ltGo');
  assert.ok(await page.locator('text=This lesson has linked tasks').count());
});

test('school sync: sandbox import, field ownership and manual-only-for-missing', async () => {
  await go('integrations');
  await page.click('[data-act=integConnect][data-id=sandbox]');
  await page.click('[data-act=importGo]'); await page.waitForTimeout(200);
  const s = await ev(() => { const s = S.subjects.find(x => x.code === 'MATH 152'); return { teacher: isSynced(s, 'teacher'), credits: isSynced(s, 'credits'), grades: isSynced(s, 'grades') }; });
  assert.deepEqual(s, { teacher: true, credits: false, grades: true });
  // a manual edit is undoable, but undo never restores over school-owned values
  await ev(() => { const s = S.subjects.find(x => x.code === 'MATH 152'); s.credits = 5; Store.save('subjects'); });
  await page.waitForTimeout(20);
  await ev(() => Undo.suspend(() => { const s = S.subjects.find(x => x.code === 'MATH 152'); s.teacher = 'Changed by school'; Store.save('subjects'); }));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  assert.equal(await ev(() => S.subjects.find(x => x.code === 'MATH 152').teacher), 'Changed by school');
  assert.equal(await ev(() => S.subjects.find(x => x.code === 'MATH 152').credits), 4);
});

test('OneRoster and iCalendar imports are understood', async () => {
  await go('integrations');
  page.once('filechooser', fc => fc.setFiles(sample('oneroster-export.zip')));
  await page.click('[data-act=integConnect][data-id=oneroster]'); await page.waitForSelector('[data-act=importGo]');
  await page.click('[data-act=importGo]'); await page.waitForTimeout(200);
  assert.ok(await ev(() => S.subjects.some(s => s.code === 'PHYS 150')));
  page.once('filechooser', fc => fc.setFiles(sample('canvas-calendar.ics')));
  await page.click('[data-act=integConnect][data-id=ical]'); await page.waitForSelector('[data-act=importGo]');
  await page.click('[data-act=importGo]'); await page.waitForTimeout(200);
  assert.ok(await ev(() => S.subjects.some(s => /BIO 140/.test(s.name) && s.schedule.length === 2)));
  assert.deepEqual(errors, []);
});

test('dashboard widgets can be hidden and restored with undo', async () => {
  const before = await ev(() => dashState().widgets.length);
  await page.click('[data-act=dashEditToggle]');
  await page.click('[data-act=wgHide] >> nth=0');
  assert.equal(await ev(() => dashState().widgets.length), before - 1);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  assert.equal(await ev(() => dashState().widgets.length), before);
});
