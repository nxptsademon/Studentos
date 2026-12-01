import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { addDays, fmt, relative, today } from '@/core/dates';
import { deckStats, intervalLabel, mcOptions, newCard, record, shuffle, similar, sm2, type Grade } from '@/core/flashcards';
import { uid } from '@/core/ids';
import { renderMarkdown } from '@/core/markdown';
import { SUBJECT_COLORS } from '@/core/prefs';
import type { Deck, Flashcard } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { Badge, Button, Card, EmptyState, ProgressBar } from '@/ui/kit';
import { Confirm, Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

type StudyMode = 'spaced' | 'normal' | 'mc' | 'written' | 'quiz' | 'timed';
const MODES: { id: StudyMode; label: string; icon: IconName; desc: string; min: number }[] = [
  { id: 'spaced', label: 'Spaced repetition', icon: 'brain', desc: 'Due cards, graded Again / Hard / Good / Easy', min: 1 },
  { id: 'normal', label: 'Flip through', icon: 'layers', desc: 'Every card, mark what you know', min: 1 },
  { id: 'mc', label: 'Multiple choice', icon: 'list', desc: 'Pick the right answer from four', min: 2 },
  { id: 'written', label: 'Written answer', icon: 'pen', desc: 'Type the answer — small typos are fine', min: 1 },
  { id: 'quiz', label: 'Quiz', icon: 'target', desc: 'Mixed questions with a final score', min: 2 },
  { id: 'timed', label: 'Timed', icon: 'timer', desc: '10 seconds per card', min: 2 }
];
const Face = ({ text }: { text: string }) => <div className="md fc-md" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />;

/** Save a reviewed card back into its deck and count today's review. */
function saveReview(deckId: string, card: Flashcard) {
  update(null, w => {
    const d = w.decks.find(x => x.id === deckId);
    const i = d?.cards.findIndex(c => c.id === card.id) ?? -1;
    if (d && i >= 0) d.cards[i] = card;
    const t = today();
    w.meta.reviews = { ...w.meta.reviews, [t]: (w.meta.reviews[t] ?? 0) + 1 };
  });
}

interface Session { mode: StudyMode; title: string; items: { deck: string; card: Flashcard }[]; pool: Flashcard[] }

function Study({ session, onEnd }: { session: Session; onEnd: () => void }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [right, setRight] = useState(0), [wrong, setWrong] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState(''), [lastOk, setLastOk] = useState<boolean | null>(null);
  const [timeLeft, setTimeLeft] = useState(1);
  const total = session.items.length;
  const item = session.items[i];
  const mode: StudyMode = session.mode === 'quiz' ? (i % 2 ? 'written' : 'mc') : session.mode === 'timed' ? 'mc' : session.mode;
  const opts = useMemo(() => (item && mode === 'mc' ? mcOptions(session.pool, item.card) : []), [item, mode, session.pool]);

  const next = useCallback(() => { setI(x => x + 1); setFlipped(false); setPicked(null); setTyped(''); setLastOk(null); setTimeLeft(1); }, []);
  const mark = useCallback((ok: boolean, grade?: Grade) => {
    if (!item) return;
    let c = record(item.card, ok);
    if (session.mode !== 'normal') c = sm2(c, grade ?? (ok ? 3 : 1));
    saveReview(item.deck, c);
    if (ok) setRight(x => x + 1); else setWrong(x => x + 1);
  }, [item, session.mode]);
  const pick = useCallback((k: number) => {
    if (picked !== null || !item) return;
    setPicked(k);
    mark(k >= 0 && opts[k]?.id === item.card.id);
    setFlipped(true);
  }, [picked, item, opts, mark]);

  useEffect(() => {
    if (session.mode !== 'timed' || picked !== null || i >= total) return;
    const t0 = Date.now();
    const iv = setInterval(() => { const r = 1 - (Date.now() - t0) / 10_000; setTimeLeft(Math.max(0, r)); if (r <= 0) { clearInterval(iv); pick(-1); } }, 100);
    return () => clearInterval(iv);
  }, [session.mode, picked, i, total, pick]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'Escape') { onEnd(); return; }
      if (i >= total) return;
      if (e.key === ' ' && (mode === 'spaced' || mode === 'normal') && !flipped) { e.preventDefault(); setFlipped(true); }
      else if (/^[1-4]$/.test(e.key)) {
        if (mode === 'spaced' && flipped) { mark(Number(e.key) > 1, Number(e.key) as Grade); next(); }
        else if (mode === 'mc') pick(Number(e.key) - 1);
      } else if (e.key === 'Enter' && (picked !== null || lastOk !== null)) next();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [i, total, mode, flipped, picked, lastOk, mark, next, pick, onEnd]);

  if (i >= total) {
    const sc = right + wrong ? Math.round((right / (right + wrong)) * 100) : 0;
    return (
      <div className="fc-stage done">
        <div className="big-num" style={{ fontSize: 54 }}>{sc}%</div>
        <h2>Session complete</h2>
        <p className="muted">{right + wrong} card{right + wrong === 1 ? '' : 's'} · {right} right · {wrong} to review again</p>
        <Button variant="primary" onClick={onEnd}>Done</Button>
      </div>
    );
  }
  const c = item!.card;
  const check = (e: FormEvent) => { e.preventDefault(); const ok = similar(typed, c.back); setLastOk(ok); mark(ok); setFlipped(true); };

  return (
    <div className="study">
      <div className="row" style={{ marginBottom: 10 }}>
        <Button size="sm" variant="ghost" icon="x" onClick={onEnd}>End session</Button>
        <span className="spacer" /><span className="muted small">{session.title} · {MODES.find(m => m.id === session.mode)!.label}</span><span className="spacer" />
        <span className="mono small">{i + 1} / {total}</span>
      </div>
      <ProgressBar value={(i / total) * 100} label="Session progress" />
      {session.mode === 'timed' && <div style={{ marginTop: 6 }}><ProgressBar value={timeLeft * 100} color="var(--warn)" label="Time left" /></div>}
      <div className="fc-stage">
        <div className={`fc${flipped ? ' flip' : ''}`} role="button" tabIndex={0} aria-label={flipped ? 'Answer' : 'Question — click to flip'}
          onClick={() => { if (mode === 'spaced' || mode === 'normal') setFlipped(f => !f); }}>
          <div className="fc-in">
            <div className="fc-face"><span className="lab">Question</span><Face text={c.front} />{c.img && <img alt="" src={c.img} />}</div>
            <div className="fc-face back"><span className="lab">Answer</span><Face text={c.back} /></div>
          </div>
        </div>
        {mode === 'spaced' && (flipped ? (
          <div className="grade-btns">
            {([['Again', 1], ['Hard', 2], ['Good', 3], ['Easy', 4]] as const).map(([l, g]) => (
              <button key={g} type="button" className="btn" onClick={() => { mark(g > 1, g); next(); }}><span>{l}</span><small>{intervalLabel(c, g)} · {g}</small></button>
            ))}
          </div>
        ) : <Button variant="primary" onClick={() => setFlipped(true)}>Show answer <kbd>Space</kbd></Button>)}
        {mode === 'normal' && (flipped ? (
          <div className="row"><Button icon="x" onClick={() => { mark(false); next(); }}>Still learning</Button><Button variant="accent" icon="check" onClick={() => { mark(true); next(); }}>Got it</Button></div>
        ) : <div className="row"><Button variant="primary" onClick={() => setFlipped(true)}>Flip</Button><Button icon="right" onClick={next}>Skip</Button></div>)}
        {mode === 'mc' && (
          <>
            <div className="opts">
              {opts.map((o, k) => (
                <button key={o.id} type="button" disabled={picked !== null} onClick={() => pick(k)}
                  className={`opt${picked !== null ? (o.id === c.id ? ' ok' : k === picked ? ' no' : '') : ''}`}>
                  <span className="faint mono tiny">{k + 1}</span><Face text={o.back} />
                </button>
              ))}
            </div>
            {picked !== null && <Button variant="primary" icon="arrow" onClick={next}>Next</Button>}
          </>
        )}
        {mode === 'written' && (lastOk === null ? (
          <form className="row" style={{ width: 'min(640px, 100%)' }} onSubmit={check}>
            <input className="input" style={{ flex: 1 }} autoFocus placeholder="Type your answer…" aria-label="Your answer" value={typed} onChange={e => setTyped(e.target.value)} />
            <Button variant="primary" type="submit" disabled={!typed.trim()}>Check</Button>
          </form>
        ) : (
          <div className="row">
            <Badge tone={lastOk ? 'ok' : 'bad'}>{lastOk ? 'Correct' : 'Not quite'}</Badge>
            {!lastOk && <Button size="sm" variant="ghost" onClick={() => { setLastOk(true); setRight(x => x + 1); setWrong(x => x - 1); saveReview(item!.deck, sm2(record(c, true), 3)); }}>I was right</Button>}
            <Button variant="primary" icon="arrow" onClick={next}>Next</Button>
          </div>
        ))}
        <p className="faint tiny">{mode === 'spaced' ? 'Space to flip · 1–4 to grade · Esc to end' : mode === 'mc' ? 'Press 1–4 to answer · Enter for next' : mode === 'written' ? 'Enter to check' : 'Space to flip'}</p>
      </div>
    </div>
  );
}

function DeckEditor({ deck, onClose }: { deck: Deck | null; onClose: () => void }) {
  const ws = useWorkspace(w => w);
  const [d, setD] = useState<Deck>(() => deck ? { ...deck } : { id: uid(), name: '', subject: '', category: '', color: SUBJECT_COLORS[ws.decks.length % SUBJECT_COLORS.length]!, cards: [] });
  const [confirm, setConfirm] = useState(false);
  if (confirm && deck) return <Confirm title={`Delete ${deck.name}?`} confirmLabel="Delete deck" onCancel={() => setConfirm(false)} onConfirm={() => { update('Delete deck', w => { w.decks = w.decks.filter(x => x.id !== deck.id); }); toast('Deck deleted', { icon: 'trash', body: 'Press Ctrl+Z to undo.' }); onClose(); }}>Its {deck.cards.length} cards will be deleted. You can undo this with Ctrl+Z.</Confirm>;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim()) return;
    update(deck ? 'Edit deck' : 'New deck', w => {
      const i = w.decks.findIndex(x => x.id === d.id);
      const clean = { ...d, name: d.name.trim(), category: d.category.trim() };
      if (i >= 0) w.decks[i] = { ...w.decks[i]!, ...clean, cards: w.decks[i]!.cards }; else w.decks.push(clean);
    });
    onClose();
  };
  return (
    <Modal title={deck ? 'Edit deck' : 'New deck'} onClose={onClose}
      footer={<>{deck && <Button variant="danger" icon="trash" onClick={() => setConfirm(true)}>Delete</Button>}<span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="deck-form" disabled={!d.name.trim()}>{deck ? 'Save' : 'Create deck'}</Button></>}>
      <form id="deck-form" className="fgrid" onSubmit={save}>
        <Field label="Name" full><input className="input" autoFocus required value={d.name} placeholder="e.g. Organic chemistry reactions" onChange={e => setD({ ...d, name: e.target.value })} /></Field>
        <Field label="Subject"><select className="input" value={d.subject} onChange={e => setD({ ...d, subject: e.target.value })}><option value="">No subject</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Category"><input className="input" value={d.category} placeholder="e.g. Vocabulary" onChange={e => setD({ ...d, category: e.target.value })} /></Field>
        <Field label="Colour" full><div className="colors">{SUBJECT_COLORS.map(c => <button key={c} type="button" style={{ ['--c' as string]: c }} aria-pressed={d.color === c} aria-label={c} onClick={() => setD({ ...d, color: c })} />)}</div></Field>
      </form>
    </Modal>
  );
}

function CardEditor({ deckId, card, onClose }: { deckId: string; card: Flashcard | null; onClose: () => void }) {
  const [front, setFront] = useState(card?.front ?? ''), [back, setBack] = useState(card?.back ?? '');
  const [added, setAdded] = useState(0);
  const save = (another: boolean) => {
    if (!front.trim() || !back.trim()) return;
    update(card ? 'Edit card' : 'Add card', w => {
      const d = w.decks.find(x => x.id === deckId);
      if (!d) return;
      if (card) { const i = d.cards.findIndex(c => c.id === card.id); if (i >= 0) d.cards[i] = { ...d.cards[i]!, front, back }; }
      else d.cards.push(newCard(front.trim(), back.trim()));
    });
    if (another && !card) { setFront(''); setBack(''); setAdded(n => n + 1); document.querySelector<HTMLTextAreaElement>('#card-front')?.focus(); }
    else onClose();
  };
  const remove = () => { update('Delete card', w => { const d = w.decks.find(x => x.id === deckId); if (d) d.cards = d.cards.filter(c => c.id !== card!.id); }); onClose(); };
  return (
    <Modal title={card ? 'Edit card' : 'Add cards'} onClose={onClose} wide
      footer={<>{card && <Button variant="danger" icon="trash" onClick={remove}>Delete</Button>}{added > 0 && <span className="small muted">{added} added</span>}<span className="spacer" /><Button onClick={onClose}>{added ? 'Done' : 'Cancel'}</Button>
        {!card && <Button disabled={!front.trim() || !back.trim()} onClick={() => save(true)}>Add & next</Button>}
        <Button variant="primary" disabled={!front.trim() || !back.trim()} onClick={() => save(false)}>{card ? 'Save' : 'Add card'}</Button></>}>
      <div className="fgrid">
        <Field label="Front (question)"><textarea id="card-front" className="input" autoFocus value={front} onChange={e => setFront(e.target.value)} placeholder="Supports Markdown and $LaTeX$" /></Field>
        <Field label="Back (answer)"><textarea className="input" value={back} onChange={e => setBack(e.target.value)} /></Field>
        {(front || back) && <><div className="fc-preview"><Face text={front || ' '} /></div><div className="fc-preview"><Face text={back || ' '} /></div></>}
      </div>
    </Modal>
  );
}

export function FlashcardsPage() {
  const ws = useWorkspace(w => w);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [deckDialog, setDeckDialog] = useState<Deck | null | 'new'>(null);
  const [cardDialog, setCardDialog] = useState<{ card: Flashcard | null } | null>(null);
  const d0 = today();
  const deck = deckId ? ws.decks.find(x => x.id === deckId) : undefined;
  const allCards = ws.decks.flatMap(x => x.cards);
  const dueAll = ws.decks.flatMap(x => x.cards.filter(c => c.due <= d0).map(card => ({ deck: x.id, card })));
  const subjectName = (id: string) => ws.subjects.find(s => s.id === id)?.name ?? 'No subject';

  const start = (d: Deck, mode: StudyMode) => {
    const src = mode === 'spaced' ? d.cards.filter(c => c.due <= d0) : d.cards;
    if (!src.length) { toast('Nothing due', { icon: 'check', body: 'Every card in this deck is up to date. Try another mode.' }); return; }
    setSession({ mode, title: d.name, items: shuffle(src).map(card => ({ deck: d.id, card })), pool: d.cards });
  };

  if (session) return <div className="page"><Study session={session} onEnd={() => setSession(null)} /></div>;

  if (deck) {
    const st = deckStats(deck, d0);
    return (
      <div className="page">
        <div className="row" style={{ marginBottom: 14 }}><Button size="sm" variant="ghost" icon="left" onClick={() => setDeckId(null)}>All decks</Button></div>
        <div className="page-head">
          <div><h1>{deck.name}</h1><p>{subjectName(deck.subject)}{deck.category && ` · ${deck.category}`} · {deck.cards.length} cards</p></div>
          <div className="row"><Button icon="edit" onClick={() => setDeckDialog(deck)}>Edit deck</Button><Button variant="primary" icon="plus" onClick={() => setCardDialog({ card: null })}>Add cards</Button></div>
        </div>
        <div className="subj-grid-detail">
          <div className="col-stack">
            <Card title="Study" icon="play">
              <div className="modes">
                {MODES.map(m => (
                  <button key={m.id} type="button" className="mode" disabled={deck.cards.length < m.min} onClick={() => start(deck, m.id)}>
                    <Icon name={m.icon} /><span><b>{m.label}{m.id === 'spaced' && st.due ? ` · ${st.due} due` : ''}</b><br /><span className="small muted">{m.desc}</span></span>
                  </button>
                ))}
              </div>
            </Card>
            <Card title="Cards" icon="layers">
              {deck.cards.length === 0 ? <EmptyState icon="layers" title="No cards yet">Add your first card — Markdown and LaTeX work on both sides.</EmptyState> : (
                <div className="list">
                  {deck.cards.map(c => (
                    <button key={c.id} type="button" className="li clickable plain card-row" onClick={() => setCardDialog({ card: c })}>
                      <span className="small trunc"><b>{c.front}</b></span><span className="small muted trunc">{c.back}</span>
                      <span className="tag">{c.interval >= 21 ? 'Mastered' : c.reps ? `Due ${relative(c.due).toLowerCase()}` : 'New'}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>
          <div className="col-stack">
            <Card title="Statistics" icon="chart">
              <div className="kpis"><div className="kpi"><div className="v">{st.accuracy}%</div><div className="l">Accuracy</div></div><div className="kpi"><div className="v">{st.retention}%</div><div className="l">Retention</div></div><div className="kpi"><div className="v">{st.mastered}</div><div className="l">Mastered</div></div><div className="kpi"><div className="v">{st.reviews}</div><div className="l">Reviews</div></div></div>
              <div className="stack-bar" role="img" aria-label={`${st.fresh} new, ${st.learning} learning, ${st.mastered} mastered`}>
                <i style={{ flex: st.fresh, background: 'var(--panel-3)' }} /><i style={{ flex: st.learning, background: 'var(--warn)' }} /><i style={{ flex: st.mastered, background: 'var(--ok)' }} />
              </div>
              <div className="row tiny muted" style={{ marginTop: 6 }}><span>{st.fresh} new</span><span>{st.learning} learning</span><span>{st.mastered} mastered</span></div>
            </Card>
            <Card title="Difficult cards" icon="flag">
              {st.hard.length === 0 ? <p className="muted small">None right now.</p> : <div className="list">{st.hard.map(c => <button key={c.id} type="button" className="li clickable plain" onClick={() => setCardDialog({ card: c })}><span className="t trunc" style={{ flex: 1, textAlign: 'left' }}>{c.front}</span><span className="faint tiny mono">ease {c.ease.toFixed(1)}</span></button>)}</div>}
            </Card>
          </div>
        </div>
        {deckDialog && <DeckEditor deck={deckDialog === 'new' ? null : deckDialog} onClose={() => { setDeckDialog(null); if (!ws.decks.some(x => x.id === deck.id)) setDeckId(null); }} />}
        {cardDialog && <CardEditor deckId={deck.id} card={cardDialog.card} onClose={() => setCardDialog(null)} />}
      </div>
    );
  }

  const history = Array.from({ length: 21 }, (_, i) => addDays(d0, i - 20));
  const maxRev = Math.max(5, ...history.map(x => ws.meta.reviews[x] ?? 0));
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Flashcards</h1><p>{ws.decks.length} decks · {allCards.length} cards · {dueAll.length} due today</p></div>
        <div className="row">
          {dueAll.length > 0 && <Button variant="accent" icon="brain" onClick={() => setSession({ mode: 'spaced', title: 'All due cards', items: shuffle(dueAll), pool: allCards })}>Review all due</Button>}
          <Button variant="primary" icon="plus" onClick={() => setDeckDialog('new')}>New deck</Button>
        </div>
      </div>
      {ws.decks.length === 0 ? <EmptyState icon="layers" title="No decks yet">Create a deck and add cards — spaced repetition schedules your reviews.</EmptyState> : (
        <div className="subj-grid">
          {ws.decks.map(x => {
            const st = deckStats(x, d0);
            return (
              <article key={x.id} className="card subj" style={{ ['--c' as string]: x.color }} role="button" tabIndex={0} onClick={() => setDeckId(x.id)} onKeyDown={e => { if (e.key === 'Enter') setDeckId(x.id); }}>
                <div className="row">{x.category && <span className="tag">{x.category}</span>}<span className="spacer" />{st.due ? <Badge tone="accent">{st.due} due</Badge> : <Badge tone="ok">Up to date</Badge>}</div>
                <div><h3>{x.name}</h3><div className="faint small">{subjectName(x.subject)} · {x.cards.length} cards</div></div>
                <ProgressBar value={x.cards.length ? (st.mastered / x.cards.length) * 100 : 0} color={x.color} label="Mastered" />
                <div className="row tiny faint"><span>{st.mastered} mastered</span><span className="spacer" /><span>{st.accuracy}% accuracy</span></div>
              </article>
            );
          })}
        </div>
      )}
      <Card title="Reviews · last 3 weeks" icon="chart" className="mt">
        <div className="bars" style={{ height: 110 }}>
          {history.map((x, i) => <div key={x} className={`b${x === d0 ? ' hl' : ''}`} title={`${fmt(x)}: ${ws.meta.reviews[x] ?? 0} cards`}><i style={{ height: `${((ws.meta.reviews[x] ?? 0) / maxRev) * 100}%` }} /><span>{i % 5 === 0 || i === 20 ? fmt(x, { month: 'numeric', day: 'numeric' }) : ''}</span></div>)}
        </div>
      </Card>
      {deckDialog && <DeckEditor deck={deckDialog === 'new' ? null : deckDialog} onClose={() => setDeckDialog(null)} />}
    </div>
  );
}
