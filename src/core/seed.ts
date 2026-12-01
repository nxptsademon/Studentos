/**
 * Sample workspace for a fictional student, generated relative to today so the
 * app always looks current on first launch. Ported from the original web app.
 */
import { addDays, dow, hm, monday, today } from './dates';
import { rng, uid } from './ids';
import { defaultPrefs } from './prefs';
import { buildTimetableFromSubjects, rebuildSchedules } from './timetable';
import type { Activity, CalendarEvent, Deck, Flashcard, FocusSession, Folder, Goal, Note, Reminder, StudyBlock, Subject, Task, Weekday, Workspace } from './types';
import { SCHEMA_VERSION } from './workspace';

type RawSubject = Omit<Subject, 'schedule'> & { schedule: { day: number; start: string; end: string }[] };

export function createSampleWorkspace(): Workspace {
  const T = (n: number) => addDays(today(), n);
  const r = rng(42);
  const subjects: Subject[] = ([
    { id: 's1', name: 'Calculus II', code: 'MATH 152', color: '#ff5b14', teacher: 'Dr. Elena Park', email: 'e.park@northfield.edu', room: 'Hall B · 204', credits: 4, description: 'Integration techniques, sequences and series, parametric equations and polar coordinates.', schedule: [{ day: 1, start: '09:00', end: '10:15' }, { day: 3, start: '09:00', end: '10:15' }, { day: 5, start: '09:00', end: '09:50' }], attendance: { attended: 34, total: 36 }, grades: [{ name: 'Quiz 1', score: 92, weight: 5 }, { name: 'Midterm', score: 84, weight: 25 }, { name: 'Problem sets', score: 90, weight: 20 }], resources: [{ title: 'Paul’s Online Math Notes — Calc II', url: 'https://tutorial.math.lamar.edu/Classes/CalcII/CalcII.aspx' }, { title: 'Course syllabus (PDF)', url: '' }], target: 90 },
    { id: 's2', name: 'Data Structures', code: 'CS 201', color: '#2563eb', teacher: 'Prof. James Okafor', email: 'j.okafor@northfield.edu', room: 'Engineering Lab 3', credits: 4, description: 'Lists, stacks, queues, trees, heaps, hash tables and graphs, with complexity analysis in Java.', schedule: [{ day: 2, start: '11:00', end: '12:15' }, { day: 4, start: '11:00', end: '12:15' }, { day: 4, start: '14:00', end: '15:50' }], attendance: { attended: 30, total: 31 }, grades: [{ name: 'Lab 1–4', score: 96, weight: 20 }, { name: 'Midterm', score: 88, weight: 25 }, { name: 'Project 1', score: 93, weight: 15 }], resources: [{ title: 'VisuAlgo — algorithm animations', url: 'https://visualgo.net/en' }, { title: 'Java documentation', url: 'https://docs.oracle.com/en/java/' }], target: 92 },
    { id: 's3', name: 'Organic Chemistry', code: 'CHEM 231', color: '#16a34a', teacher: 'Dr. Priya Raman', email: 'p.raman@northfield.edu', room: 'Science Center 110', credits: 3, description: 'Structure, bonding, stereochemistry and the reactions of alkanes, alkenes and alkyl halides.', schedule: [{ day: 1, start: '13:00', end: '14:15' }, { day: 3, start: '13:00', end: '14:15' }], attendance: { attended: 22, total: 25 }, grades: [{ name: 'Quiz 1', score: 74, weight: 10 }, { name: 'Midterm', score: 79, weight: 30 }, { name: 'Lab reports', score: 85, weight: 20 }], resources: [{ title: 'Master Organic Chemistry', url: 'https://www.masterorganicchemistry.com/' }], target: 85 },
    { id: 's4', name: 'Modern World History', code: 'HIST 110', color: '#db2777', teacher: 'Prof. Daniel Weiss', email: 'd.weiss@northfield.edu', room: 'Liberal Arts 3.12', credits: 3, description: 'Global history from 1750 to the present: revolutions, empires, world wars and decolonisation.', schedule: [{ day: 2, start: '15:00', end: '16:15' }, { day: 4, start: '09:30', end: '10:45' }], attendance: { attended: 23, total: 24 }, grades: [{ name: 'Essay 1', score: 88, weight: 20 }, { name: 'Midterm', score: 91, weight: 25 }], resources: [{ title: 'Crash Course World History', url: 'https://thecrashcourse.com/' }], target: 90 },
    { id: 's5', name: 'Linear Algebra', code: 'MATH 221', color: '#7c3aed', teacher: 'Dr. Samuel Lin', email: 's.lin@northfield.edu', room: 'Hall B · 118', credits: 3, description: 'Vector spaces, linear maps, matrices, determinants, eigenvalues and orthogonality.', schedule: [{ day: 2, start: '09:00', end: '10:15' }, { day: 5, start: '11:00', end: '12:15' }], attendance: { attended: 24, total: 25 }, grades: [{ name: 'Homework', score: 94, weight: 20 }, { name: 'Midterm', score: 86, weight: 30 }], resources: [{ title: '3Blue1Brown — Essence of linear algebra', url: 'https://www.3blue1brown.com/topics/linear-algebra' }], target: 90 },
    { id: 's6', name: 'Academic Writing', code: 'ENG 105', color: '#0891b2', teacher: 'Ms. Hannah Cole', email: 'h.cole@northfield.edu', room: 'Library Seminar 2', credits: 2, description: 'Argument, evidence and revision. Research essays with APA citations and peer review.', schedule: [{ day: 3, start: '15:30', end: '16:45' }], attendance: { attended: 12, total: 12 }, grades: [{ name: 'Annotated bibliography', score: 95, weight: 15 }, { name: 'Draft 1', score: 89, weight: 20 }], resources: [{ title: 'Purdue OWL — APA style', url: 'https://owl.purdue.edu/owl/research_and_citation/apa_style/apa_formatting_and_style_guide/general_format.html' }], target: 92 }
  ] as RawSubject[]).map(x => ({ ...x, schedule: x.schedule.map(c => ({ ...c, day: c.day as Weekday })) }));
  const tk = (o: Partial<Task> & Pick<Task, 'title' | 'subject' | 'due'>): Task => ({ id: uid(), description: '', time: '', priority: 'medium', difficulty: 'medium', category: 'Assignment', estimate: 60, repeat: 'none', tags: [], attachments: [], progress: 0, checklist: [], status: 'todo', archived: false, created: T(-5), color: '', ...o });
  const tasks: Task[] = [
    tk({ title: 'Problem Set 9 — Series convergence', subject: 's1', due: T(0), time: '23:59', priority: 'high', difficulty: 'hard', category: 'Homework', estimate: 120, status: 'doing', progress: 60, tags: ['series', 'graded'], description: 'Ratio, root and comparison tests. Show every step; Dr. Park grades the justification.', checklist: [{ id: uid(), text: 'Problems 1–4 (ratio test)', done: true }, { id: uid(), text: 'Problems 5–8 (comparison)', done: true }, { id: uid(), text: 'Problems 9–12 (alternating series)', done: false }, { id: uid(), text: 'Check answers against the key', done: false }] }),
    tk({ title: 'Read Chapter 7: Stereochemistry', subject: 's3', due: T(0), time: '18:00', priority: 'medium', difficulty: 'medium', category: 'Reading', estimate: 45, tags: ['reading'] }),
    tk({ title: 'Binary search tree — insert & delete', subject: 's2', due: T(1), time: '23:59', priority: 'urgent', difficulty: 'hard', category: 'Project', estimate: 180, status: 'doing', progress: 35, tags: ['java', 'project-2'], description: 'Implement insert, delete (with successor), and in-order traversal. JUnit tests must pass on Gradescope.', checklist: [{ id: uid(), text: 'Node class + insert', done: true }, { id: uid(), text: 'Delete with three cases', done: false }, { id: uid(), text: 'In-order iterator', done: false }, { id: uid(), text: 'Write 10 JUnit tests', done: false }] }),
    tk({ title: 'Essay outline: Causes of WWI', subject: 's4', due: T(2), time: '17:00', priority: 'medium', difficulty: 'medium', category: 'Essay', estimate: 60, tags: ['essay'], status: 'review', progress: 90 }),
    tk({ title: 'Eigenvalues worksheet', subject: 's5', due: T(3), time: '09:00', priority: 'medium', difficulty: 'medium', category: 'Homework', estimate: 50, tags: ['eigen'] }),
    tk({ title: 'Peer review — two classmates’ drafts', subject: 's6', due: T(2), time: '15:30', priority: 'low', difficulty: 'easy', category: 'Assignment', estimate: 40, tags: ['peer-review'] }),
    tk({ title: 'Lab report: Recrystallization of acetanilide', subject: 's3', due: T(4), time: '13:00', priority: 'high', difficulty: 'hard', category: 'Lab', estimate: 150, tags: ['lab', 'graded'], checklist: [{ id: uid(), text: 'Results table + yield %', done: false }, { id: uid(), text: 'Melting point discussion', done: false }, { id: uid(), text: 'Sources of error', done: false }] }),
    tk({ title: 'Review lecture notes for Calc quiz', subject: 's1', due: T(5), priority: 'medium', difficulty: 'easy', category: 'Revision', estimate: 45, repeat: 'weekly', tags: ['quiz'] }),
    tk({ title: 'Email Prof. Okafor about office hours', subject: 's2', due: T(1), time: '12:00', priority: 'low', difficulty: 'easy', category: 'Admin', estimate: 10 }),
    tk({ title: 'Research essay — find 6 peer-reviewed sources', subject: 's6', due: T(8), priority: 'medium', difficulty: 'medium', category: 'Essay', estimate: 90, tags: ['research'] }),
    tk({ title: 'Apply: Summer research assistant (Bio lab)', subject: '', due: T(10), priority: 'high', difficulty: 'medium', category: 'Personal', estimate: 60, tags: ['career'] }),
    tk({ title: 'Linear Algebra — Problem Set 7', subject: 's5', due: T(-1), priority: 'high', difficulty: 'medium', category: 'Homework', estimate: 90, status: 'done', progress: 100, completed: T(-1) }),
    tk({ title: 'Chem quiz 3 prep', subject: 's3', due: T(-2), priority: 'medium', difficulty: 'medium', category: 'Revision', estimate: 60, status: 'done', progress: 100, completed: T(-2) }),
    tk({ title: 'Lab 5 — Hash map with chaining', subject: 's2', due: T(-3), priority: 'high', difficulty: 'hard', category: 'Lab', estimate: 120, status: 'done', progress: 100, completed: T(-3) }),
    tk({ title: 'History reading response #6', subject: 's4', due: T(-4), priority: 'low', difficulty: 'easy', category: 'Reading', estimate: 30, status: 'done', progress: 100, completed: T(-4) }),
    tk({ title: 'Annotated bibliography', subject: 's6', due: T(-12), priority: 'medium', difficulty: 'medium', category: 'Essay', estimate: 120, status: 'done', progress: 100, completed: T(-13), archived: true })
  ];
  const notes: Note[] = [
    { id: 'n1', title: 'Convergence tests — cheat sheet', folder: 'f1', subject: 's1', tags: ['series', 'exam'], pinned: true, fav: true, updated: Date.now() - 3600e3, attachments: [], body: '# Convergence tests\n\nA quick decision path for **infinite series** $\\sum a_n$.\n\n## 1. Divergence test\nIf $\\lim_{n\\to\\infty} a_n \\neq 0$ the series diverges.\n\n## 2. Ratio test\n$$L = \\lim_{n\\to\\infty} \\left| \\frac{a_{n+1}}{a_n} \\right|$$\n\n| L | Result |\n|---|---|\n| L < 1 | Converges absolutely |\n| L > 1 | Diverges |\n| L = 1 | Inconclusive |\n\n## 3. Comparison\nCompare with a $p$-series $\\sum \\frac{1}{n^p}$, which converges when $p > 1$.\n\n> Factorials or $n$-th powers → try the **ratio test** first.\n\n### To review\n- [x] Geometric series\n- [x] Integral test\n- [ ] Alternating series estimation\n- [ ] Power series radius' },
    { id: 'n2', title: 'BST deletion — three cases', folder: 'f2', subject: 's2', tags: ['trees', 'project-2'], pinned: true, fav: false, updated: Date.now() - 86400e3, attachments: [], body: '# Deleting from a BST\n\n1. **Leaf** — just remove it.\n2. **One child** — splice the child into the parent.\n3. **Two children** — replace with the *in-order successor*, then delete the successor.\n\n```java\nNode delete(Node n, int key) {\n  if (n == null) return null;\n  if (key < n.key) n.left = delete(n.left, key);\n  else if (key > n.key) n.right = delete(n.right, key);\n  else {\n    if (n.left == null) return n.right;\n    if (n.right == null) return n.left;\n    Node s = min(n.right);\n    n.key = s.key;\n    n.right = delete(n.right, s.key);\n  }\n  return n;\n}\n```\n\nTime: $O(h)$ where $h$ is the tree height — $O(\\log n)$ when balanced.' },
    { id: 'n3', title: 'Chirality & R/S configuration', folder: 'f3', subject: 's3', tags: ['stereo'], pinned: false, fav: true, updated: Date.now() - 2 * 86400e3, attachments: [], body: '# Assigning R / S\n\n1. Rank substituents by **CIP priority** (higher atomic number wins).\n2. Point the lowest priority group *away* from you.\n3. Trace 1 → 2 → 3: clockwise = **R**, counter-clockwise = **S**.\n\n> Swapping any two groups inverts the configuration.\n\n- [ ] Practice set p. 214, #3–11\n- [ ] Make flashcards for meso compounds' },
    { id: 'n4', title: 'Causes of WWI — essay plan', folder: 'f4', subject: 's4', tags: ['essay'], pinned: false, fav: false, updated: Date.now() - 3 * 86400e3, attachments: [], body: '# Thesis\nThe alliance system turned a regional crisis into a continental war.\n\n## Body paragraphs\n1. **Militarism** — arms race, the Schlieffen Plan\n2. **Alliances** — Triple Entente vs. Triple Alliance\n3. **Imperialism** — Moroccan crises, Balkan rivalries\n4. **Nationalism** — Serbia, Pan-Slavism, the July Crisis\n\n## Sources\n- Clark, *The Sleepwalkers* (2012)\n- MacMillan, *The War That Ended Peace* (2013)' },
    { id: 'n5', title: 'Eigenvalues in one page', folder: 'f1', subject: 's5', tags: ['eigen'], pinned: false, fav: false, updated: Date.now() - 5 * 86400e3, attachments: [], body: '# Eigenvalues\n\n$A\\mathbf{v} = \\lambda \\mathbf{v}$ for a non-zero vector $\\mathbf{v}$.\n\nSolve the characteristic equation:\n$$\\det(A - \\lambda I) = 0$$\n\nFor a $2\\times2$ matrix, $\\lambda^2 - \\operatorname{tr}(A)\\lambda + \\det(A) = 0$.' },
    { id: 'n6', title: 'Weekly reflection', folder: 'f5', subject: '', tags: ['journal'], pinned: false, fav: false, updated: Date.now() - 6 * 86400e3, attachments: [], body: '# Week 12\n\n**What went well:** finished the hash map lab two days early.\n\n**What to change:** start chem lab reports the day of the lab, not the night before.\n\n- [x] 15 hours of focused study\n- [ ] Sleep before midnight 5/7 nights' }
  ];
  const folders: Folder[] = [{ id: 'f1', name: 'Mathematics' }, { id: 'f2', name: 'Computer Science' }, { id: 'f3', name: 'Chemistry' }, { id: 'f4', name: 'Humanities' }, { id: 'f5', name: 'Personal' }];
  const card = (f: string, b: string, o: { hard?: boolean } = {}): Flashcard => { const reps = Math.floor(r() * 6); const iv = reps ? [1, 3, 7, 16, 35][Math.min(4, reps - 1)]! : 0; return { id: uid(), front: f, back: b, ease: 2.5 - (o.hard ? .6 : 0), interval: o.hard ? 1 : iv, reps: o.hard ? 2 : reps, due: o.hard ? T(0) : T(reps ? Math.floor(r() * 6) - 2 : 0), history: Array.from({ length: Math.min(8, reps + 2) }, () => ({ t: Date.now() - Math.floor(r() * 20) * 86400e3, ok: o.hard ? r() > .6 : r() > .15 })), img: '' }; };
  const decks: Deck[] = [
    { id: 'd1', name: 'Calculus II — Series', subject: 's1', category: 'Formulas', color: '#ff5b14', cards: [card('Geometric series $\\sum ar^n$ converges when…', '$|r| < 1$, with sum $\\frac{a}{1-r}$'), card('$p$-series $\\sum 1/n^p$ converges when…', '$p > 1$'), card('Ratio test: $L<1$ means…', 'The series converges absolutely'), card('Maclaurin series of $e^x$', '$\\sum_{n=0}^{\\infty} \\frac{x^n}{n!}$'), card('Maclaurin series of $\\sin x$', '$\\sum \\frac{(-1)^n x^{2n+1}}{(2n+1)!}$', { hard: true }), card('Alternating series test conditions', '$b_n$ decreasing and $\\lim b_n = 0$'), card('Radius of convergence uses which test?', 'Usually the ratio test on $|a_{n+1}/a_n|$', { hard: true }), card('Integral test requires $f$ to be…', 'Positive, continuous and decreasing')] },
    { id: 'd2', name: 'Big-O & Data Structures', subject: 's2', category: 'Concepts', color: '#2563eb', cards: [card('Average lookup in a hash table', '$O(1)$'), card('Worst-case search in an unbalanced BST', '$O(n)$', { hard: true }), card('Heap insert complexity', '$O(\\log n)$'), card('Which structure gives FIFO order?', 'Queue'), card('In-order traversal of a BST yields…', 'Keys in sorted order'), card('BFS uses which structure?', 'A queue'), card('DFS uses which structure?', 'A stack (or recursion)'), card('Amortised cost of ArrayList append', '$O(1)$')] },
    { id: 'd3', name: 'Functional groups', subject: 's3', category: 'Vocabulary', color: '#16a34a', cards: [card('–OH attached to an alkyl carbon', 'Alcohol'), card('C=O at the end of a chain (–CHO)', 'Aldehyde', { hard: true }), card('C=O within a chain', 'Ketone'), card('–COOH', 'Carboxylic acid'), card('R–O–R′', 'Ether'), card('–NH₂', 'Amine', { hard: true })] },
    { id: 'd4', name: 'Modern history dates', subject: 's4', category: 'Dates', color: '#db2777', cards: [card('Start of the French Revolution', '1789'), card('Congress of Vienna', '1814–1815'), card('Assassination of Franz Ferdinand', '28 June 1914'), card('Treaty of Versailles signed', '1919'), card('Indian independence', '1947')] }
  ];
  const activities: Activity[] = [
    { id: 'a1', name: 'Northfield Hackathon — 2nd place', type: 'Competitions', description: 'Built a campus study-room finder in 36 hours with a team of four. Owned the React front end and the occupancy API.', start: T(-40), end: T(-38), skills: ['React', 'APIs', 'Teamwork'], achievements: ['2nd of 41 teams', 'Best UI award'], photos: [], documents: [], certificates: ['Hackathon certificate'], color: '#ff5b14' },
    { id: 'a2', name: 'Peer tutor — Calculus', type: 'Volunteering', description: 'Weekly drop-in tutoring at the Math Learning Center, about 6 students per session.', start: T(-80), end: '', skills: ['Teaching', 'Communication'], achievements: ['48 tutoring hours'], photos: [], documents: [], certificates: [], color: '#16a34a' },
    { id: 'a3', name: 'Robotics Club — software lead', type: 'Clubs', description: 'Lead a five-person team writing autonomous navigation code for the regional robotics challenge.', start: T(-200), end: '', skills: ['C++', 'ROS', 'Leadership'], achievements: ['Regional semifinalist'], photos: [], documents: [], certificates: [], color: '#2563eb' },
    { id: 'a4', name: 'Intro to Machine Learning (online)', type: 'Courses', description: 'Twelve-week online course: regression, classification, neural networks.', start: T(-260), end: T(-180), skills: ['Python', 'scikit-learn'], achievements: ['Final grade 97%'], photos: [], documents: [], certificates: ['Course completion certificate'], color: '#7c3aed' },
    { id: 'a5', name: 'Intramural volleyball', type: 'Sports', description: 'Outside hitter for the co-ed intramural team, Thursday nights.', start: T(-90), end: '', skills: ['Teamwork'], achievements: ['Fall league champions'], photos: [], documents: [], certificates: [], color: '#db2777' },
    { id: 'a6', name: 'Summer IT intern — City Library', type: 'Internships', description: 'Migrated the branch catalogue kiosks to a new booking system; wrote staff documentation.', start: T(-520), end: T(-450), skills: ['Linux', 'Documentation', 'Support'], achievements: ['Reduced kiosk downtime by a third'], photos: [], documents: [], certificates: [], color: '#0891b2' }
  ];
  const reminders: Reminder[] = [
    { id: uid(), title: 'Submit Problem Set 9', type: 'assignment', trigger: 'time', date: T(0), time: '21:00', repeat: 'none', interval: 1, subject: 's1', location: '', lead: 0, active: true, fired: '' },
    { id: uid(), title: 'Organic Chemistry midterm 2', type: 'exam', trigger: 'time', date: T(6), time: '13:00', repeat: 'none', interval: 1, subject: 's3', location: 'Science Center 110', lead: 1440, active: true, fired: '' },
    { id: uid(), title: 'Pack lab coat & goggles', type: 'event', trigger: 'subject', date: '', time: '', repeat: 'none', interval: 1, subject: 's3', location: '', lead: 60, active: true, fired: '' },
    { id: uid(), title: 'Return library books', type: 'event', trigger: 'location', date: '', time: '', repeat: 'none', interval: 1, subject: '', location: 'Main Library', lead: 0, active: true, fired: '' },
    { id: uid(), title: 'Evening review session', type: 'study', trigger: 'time', date: T(0), time: '19:30', repeat: 'daily', interval: 1, subject: '', location: '', lead: 0, active: true, fired: '' },
    { id: uid(), title: 'Weekly planning', type: 'study', trigger: 'time', date: addDays(monday(today()), 6), time: '18:00', repeat: 'custom', interval: 7, subject: '', location: '', lead: 0, active: true, fired: '' }
  ];
  const events: CalendarEvent[] = [
    { id: 'e1', title: 'Organic Chemistry midterm 2', type: 'exam', date: T(6), start: '13:00', end: '14:15', subject: 's3', location: 'Science Center 110' },
    { id: 'e2', title: 'Calculus II quiz 4', type: 'exam', date: T(5), start: '09:00', end: '09:30', subject: 's1', location: 'Hall B · 204' },
    { id: 'e3', title: 'Data Structures final exam', type: 'exam', date: T(17), start: '10:00', end: '12:00', subject: 's2', location: 'Gym A' },
    { id: 'e4', title: 'Calculus II final exam', type: 'exam', date: T(19), start: '09:00', end: '11:00', subject: 's1', location: 'Hall B · 204' },
    { id: 'e5', title: 'Career fair', type: 'event', date: T(3), start: '12:00', end: '15:00', subject: '', location: 'Student Union' },
    { id: 'e6', title: 'Robotics club meeting', type: 'event', date: T(1), start: '18:00', end: '19:30', subject: '', location: 'Makerspace' },
    { id: 'e7', title: 'History essay due', type: 'deadline', date: T(9), start: '23:59', end: '', subject: 's4', location: '' }
  ];
  // focus sessions: ~10 weeks of believable history
  const sessions: FocusSession[] = [];
  for (let d = -182; d <= 0; d++) {
    const date = T(d); const wd = dow(date); let n = Math.floor(r() * 4) + (wd === 0 || wd === 6 ? 0 : 1);
    if (d === 0) n = 2; if (r() < .07 && d < -16) n = 0; if (d > -16 && !n) n = 1; if (d < -70 && r() < .45) n = 0;
    for (let k = 0; k < n; k++) { const s = subjects[Math.floor(r() * subjects.length)]!; const m = [25, 25, 25, 50, 45, 30, 60][Math.floor(r() * 7)]!; sessions.push({ id: uid(), date, start: hm(8 * 60 + Math.floor(r() * 12) * 60), minutes: m, subject: s.id, mode: m === 25 ? 'pomodoro' : 'custom', task: '' }); }
  }
  const mon = monday(today());
  const blocks: StudyBlock[] = [
    { id: uid(), title: 'Calc PS9 — finish', date: T(0), start: '16:00', end: '17:30', subject: 's1', done: false },
    { id: uid(), title: 'BST delete implementation', date: addDays(mon, 1), start: '19:00', end: '21:00', subject: 's2', done: false },
    { id: uid(), title: 'Chem lab report draft', date: addDays(mon, 2), start: '16:30', end: '18:30', subject: 's3', done: false },
    { id: uid(), title: 'Flashcards: series', date: addDays(mon, 3), start: '08:00', end: '08:45', subject: 's1', done: false },
    { id: uid(), title: 'Essay outline polish', date: addDays(mon, 3), start: '17:00', end: '18:00', subject: 's4', done: false },
    { id: uid(), title: 'Gym', date: addDays(mon, 4), start: '17:00', end: '18:00', subject: '', done: false },
    { id: uid(), title: 'Weekly review + plan', date: addDays(mon, 6), start: '18:00', end: '19:00', subject: '', done: false }
  ];
  const goals: Goal[] = [
    { id: uid(), title: 'Focused study', scope: 'week', target: 15, current: 0, unit: 'hours', auto: 'focus' },
    { id: uid(), title: 'Tasks completed', scope: 'week', target: 12, current: 0, unit: 'tasks', auto: 'tasks' },
    { id: uid(), title: 'Flashcards reviewed', scope: 'week', target: 150, current: 0, unit: 'cards', auto: 'cards' },
    { id: uid(), title: 'Go to every class', scope: 'week', target: 13, current: 9, unit: 'classes' },
    { id: uid(), title: 'Finish research essay draft', scope: 'month', target: 100, current: 40, unit: '%' },
    { id: uid(), title: 'Read 2 non-course books', scope: 'month', target: 2, current: 1, unit: 'books' },
    { id: uid(), title: 'Semester GPA', scope: 'semester', target: 3.8, current: 3.71, unit: 'GPA' },
    { id: uid(), title: 'Attendance above 95%', scope: 'semester', target: 95, current: 94, unit: '%' }
  ];
  // flashcard review counts by day
  const reviews: Record<string, number> = {}; for (let d = -70; d <= 0; d++) { if (r() > .3) reviews[T(d)] = Math.floor(r() * 40) + 5; }
  const profile: Workspace['profile'] = { name: 'Alex Rivera', school: 'Northfield University', major: 'Computer Science', minor: 'Mathematics', year: 'Sophomore · Class of 2029', bio: 'CS student who likes algorithms, robots and well-made tools. Peer tutor for Calculus. Looking for a summer research position in ML.', email: 'alex.rivera@northfield.edu', phone: '+1 (555) 014-2290', photo: '', skills: ['Java', 'Python', 'React', 'C++', 'Data structures', 'Public speaking'], languages: ['English — native', 'Spanish — fluent', 'Japanese — beginner'], achievements: ['Dean’s List — Spring', 'Hackathon 2nd place'], certificates: ['Intro to Machine Learning', 'CPR & First Aid'], awards: ['Merit Scholarship'], portfolio: 'https://github.com/', resume: '', socials: [{ label: 'GitHub', url: 'https://github.com/' }, { label: 'LinkedIn', url: 'https://www.linkedin.com/' }], completedCourses: 14, priorCredits: 30, priorGpa: 3.72, quickNote: 'Ask Dr. Park whether the series quiz includes power series.\nBuy goggles before Wednesday lab.', semester: { name: 'Fall semester', start: T(-84), end: T(24) } };
  const ws: Workspace = {
    schemaVersion: SCHEMA_VERSION,
    profile, subjects, tasks, notes, folders, decks, activities, reminders, sessions, events, blocks, goals,
    files: [], chats: [],
    prefs: defaultPrefs(),
    meta: { reviews, xpBonus: 0, created: Date.now() },
    timetable: { periods: [], lessons: [], weekARef: monday(profile.semester.start) },
    integrations: { connections: [] }
  };
  ws.timetable = buildTimetableFromSubjects(ws);
  rebuildSchedules(ws);
  return ws;
}

/** A blank workspace for students who want to start from scratch (keeps preferences and bell times). */
export function createEmptyWorkspace(name = ''): Workspace {
  const ws = createSampleWorkspace();
  const blankProfile = { ...ws.profile, name, school: '', major: '', minor: '', year: '', bio: '', email: '', phone: '', skills: [], languages: [], achievements: [], certificates: [], awards: [], portfolio: '', resume: '', socials: [], completedCourses: 0, priorCredits: 0, priorGpa: 0, quickNote: '' };
  return {
    ...ws, profile: blankProfile, subjects: [], tasks: [], notes: [], folders: [], decks: [], activities: [], reminders: [], sessions: [], events: [], blocks: [], goals: [], files: [], chats: [],
    meta: { ...ws.meta, reviews: {}, xpBonus: 0 },
    timetable: { ...ws.timetable, lessons: [] }
  };
}
