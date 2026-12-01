import { useEffect, useRef, useState } from 'react';
import { CalcError, evaluate, formatResult, type AngleMode } from '@/core/calc';
import { Icon } from '@/ui/Icon';

const KEY = 'studentos.calc.v1';
interface Saved { history: { expr: string; result: string }[]; mode: AngleMode }
function load(): Saved {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Saved; if (Array.isArray(s.history)) return s; } catch { /* ignore */ }
  return { history: [], mode: 'deg' };
}

const PAD: [string, string, string?][] = [
  ['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'], ['^', 'xʸ'], ['sqrt(', '√'],
  ['(', '('], [')', ')'], ['%', '%'], ['!', 'n!'], ['pi', 'π'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷', 'op'], ['DEL', '⌫', 'fn'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×', 'op'], ['AC', 'AC', 'fn'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−', 'op'], ['ans', 'Ans'],
  ['0', '0'], ['.', '.'], ['e', 'e'], ['+', '+', 'op'], ['=', '=', 'eq']
];

/** Scientific calculator with history and full keyboard support. */
export function Calculator({ compact }: { compact?: boolean }) {
  const [saved, setSaved] = useState(load);
  const [expr, setExpr] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const ans = Number(saved.history[0]?.result.replace('−', '-')) || 0;
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* ignore */ } }, [saved]);

  let preview = '';
  if (expr.trim()) { try { preview = formatResult(evaluate(expr, saved.mode, ans)); } catch { preview = ''; } }

  const run = () => {
    if (!expr.trim()) return;
    try {
      const r = formatResult(evaluate(expr, saved.mode, ans));
      setSaved(s => ({ ...s, history: [{ expr, result: r }, ...s.history].slice(0, 50) }));
      setExpr(r === '∞' || r === '−∞' ? '' : r);
      setError('');
    } catch (e) { setError(e instanceof CalcError ? e.message : 'Can’t calculate that'); }
  };
  const press = (k: string) => {
    setError('');
    if (k === '=') run();
    else if (k === 'AC') setExpr('');
    else if (k === 'DEL') setExpr(x => x.slice(0, -1));
    else setExpr(x => x + k);
    input.current?.focus();
  };

  return (
    <div className={`calc${compact ? ' compact' : ''}`}>
      <div className="calc-screen">
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className={`calc-mode${saved.mode === 'deg' ? ' on' : ''}`} onClick={() => setSaved(s => ({ ...s, mode: 'deg' }))}>DEG</button>
          <button type="button" className={`calc-mode${saved.mode === 'rad' ? ' on' : ''}`} onClick={() => setSaved(s => ({ ...s, mode: 'rad' }))}>RAD</button>
          <span className="spacer" />
          {saved.history[0] && <span className="faint tiny mono trunc">Ans = {saved.history[0].result}</span>}
        </div>
        <input ref={input} className="calc-input mono" value={expr} autoFocus aria-label="Calculation" placeholder="0" spellCheck={false}
          onChange={e => { setExpr(e.target.value); setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); run(); } else if (e.key === 'Escape') { setExpr(''); setError(''); } }} />
        <div className={`calc-out mono${error ? ' err' : ''}`} aria-live="polite">{error || (preview && preview !== expr ? `= ${preview}` : ' ')}</div>
      </div>
      <div className="calc-pad">
        {PAD.map(([k, label, kind]) => (
          <button key={k} type="button" className={`ck${kind ? ` ${kind}` : ''}`} onClick={() => press(k)} aria-label={label === '⌫' ? 'Delete' : label}>{label}</button>
        ))}
      </div>
      {!compact && saved.history.length > 0 && (
        <div className="calc-hist">
          <div className="row"><span className="faint tiny">History</span><span className="spacer" /><button type="button" className="card-link" onClick={() => setSaved(s => ({ ...s, history: [] }))}>Clear</button></div>
          {saved.history.slice(0, 8).map((h, i) => (
            <button key={i} type="button" className="calc-h" onClick={() => setExpr(h.result)} title="Use this result">
              <span className="mono faint trunc">{h.expr}</span><b className="mono">{h.result}</b>
            </button>
          ))}
        </div>
      )}
      {compact && saved.history.length > 0 && <div className="calc-hist small-h">{saved.history.slice(0, 3).map((h, i) => <button key={i} type="button" className="calc-h" onClick={() => setExpr(h.result)}><span className="mono faint trunc">{h.expr}</span><b className="mono">{h.result}</b></button>)}</div>}
      <p className="faint tiny" style={{ margin: 0 }}><Icon name="info" size="sm" /> Type with your keyboard too — e.g. <span className="mono">2sin(30)+√16</span></p>
    </div>
  );
}
