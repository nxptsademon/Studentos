/**
 * Safe scientific calculator (no eval): + − × ÷ ^ %, parentheses, implicit multiplication,
 * functions sin cos tan asin acos atan sqrt cbrt log ln abs round floor ceil, factorial (!),
 * constants pi, e, and `ans` (previous result). Angles in degrees or radians.
 */
export type AngleMode = 'deg' | 'rad';
type Tok = { t: 'num'; v: number } | { t: 'op'; v: string } | { t: 'fn'; v: string } | { t: '('; v: '(' } | { t: ')'; v: ')' };

const FNS = ['asin', 'acos', 'atan', 'sqrt', 'cbrt', 'sin', 'cos', 'tan', 'log', 'ln', 'abs', 'round', 'floor', 'ceil'];

export class CalcError extends Error {}

function tokenize(src: string, ans: number): Tok[] {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\s+/g, '').toLowerCase();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
    if (num) { out.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const word = /^[a-z]+/.exec(s.slice(i));
    if (word) {
      let w = word[0];
      // split runs like "sinpi" → "sin" "pi"
      const fn = FNS.find(f => w.startsWith(f));
      if (fn) { out.push({ t: 'fn', v: fn }); i += fn.length; continue; }
      if (w.startsWith('pi')) { out.push({ t: 'num', v: Math.PI }); i += 2; continue; }
      if (w.startsWith('ans')) { out.push({ t: 'num', v: ans }); i += 3; continue; }
      if (w.startsWith('e')) { out.push({ t: 'num', v: Math.E }); i += 1; continue; }
      w = w.slice(0, 12);
      throw new CalcError(`Unknown name “${w}”`);
    }
    if ('+-*/^%!'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    if (c === '(' || c === ')') { out.push(c === '(' ? { t: '(', v: '(' } : { t: ')', v: ')' }); i++; continue; }
    throw new CalcError(`Unexpected “${c}”`);
  }
  // implicit multiplication: 2pi, 3(4), (2)(3), 2sin30
  const res: Tok[] = [];
  for (const t of out) {
    const p = res[res.length - 1];
    if (p && (p.t === 'num' || p.t === ')' || (p.t === 'op' && (p.v === '!' || p.v === '%'))) && (t.t === 'num' || t.t === '(' || t.t === 'fn')) res.push({ t: 'op', v: '*' });
    res.push(t);
  }
  return res;
}

function fact(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new CalcError('Factorial needs a whole number ≥ 0');
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

export function evaluate(src: string, mode: AngleMode = 'deg', ans = 0): number {
  const toks = tokenize(src, ans);
  if (!toks.length) throw new CalcError('Empty expression');
  let i = 0;
  const peek = () => toks[i];
  const toRad = (x: number) => (mode === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (mode === 'deg' ? (x * 180) / Math.PI : x);
  const fixTrig = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);

  function primary(): number {
    const t = toks[i++];
    if (!t) throw new CalcError('Incomplete expression');
    if (t.t === 'num') return t.v;
    if (t.t === '(') { const v = expr(); if (peek()?.t !== ')') throw new CalcError('Missing )'); i++; return v; }
    if (t.t === 'fn') {
      const x = unary();
      switch (t.v) {
        case 'sin': return fixTrig(Math.sin(toRad(x)));
        case 'cos': return fixTrig(Math.cos(toRad(x)));
        case 'tan': { if (mode === 'deg' && Math.abs(x % 180) === 90) throw new CalcError('tan is undefined there'); return fixTrig(Math.tan(toRad(x))); }
        case 'asin': return fromRad(Math.asin(x));
        case 'acos': return fromRad(Math.acos(x));
        case 'atan': return fromRad(Math.atan(x));
        case 'sqrt': if (x < 0) throw new CalcError('Square root of a negative number'); return Math.sqrt(x);
        case 'cbrt': return Math.cbrt(x);
        case 'log': return Math.log10(x);
        case 'ln': return Math.log(x);
        case 'abs': return Math.abs(x);
        case 'round': return Math.round(x);
        case 'floor': return Math.floor(x);
        case 'ceil': return Math.ceil(x);
      }
    }
    throw new CalcError('Unexpected symbol');
  }
  function postfix(): number {
    let v = primary();
    while (peek()?.t === 'op' && (peek()!.v === '!' || peek()!.v === '%')) { const op = toks[i++]!.v; v = op === '!' ? fact(v) : v / 100; }
    return v;
  }
  function power(): number {
    const b = postfix();
    if (peek()?.t === 'op' && peek()!.v === '^') { i++; return Math.pow(b, unary()); }
    return b;
  }
  function unary(): number {
    const t = peek();
    if (t?.t === 'op' && (t.v === '-' || t.v === '+')) { i++; const v = unary(); return t.v === '-' ? -v : v; }
    return power();
  }
  function term(): number {
    let v = unary();
    while (peek()?.t === 'op' && (peek()!.v === '*' || peek()!.v === '/')) {
      const op = toks[i++]!.v, r = unary();
      if (op === '/' && r === 0) throw new CalcError('Can’t divide by zero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (peek()?.t === 'op' && (peek()!.v === '+' || peek()!.v === '-')) { const op = toks[i++]!.v; const r = term(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  const v = expr();
  if (i < toks.length) throw new CalcError(peek()?.t === ')' ? 'Too many )' : 'Unexpected input');
  if (Number.isNaN(v)) throw new CalcError('Not a real number');
  return v;
}

/** Display a result without floating-point noise. */
export function formatResult(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-9 && v !== 0)) return v.toExponential(8).replace(/\.?0+e/, 'e');
  return String(Number(v.toPrecision(12)));
}
