import { describe, expect, it } from 'vitest';
import { evaluate, formatResult } from '../calc';

const ev = (s: string, mode: 'deg' | 'rad' = 'deg', ans = 0) => formatResult(evaluate(s, mode, ans));

describe('calculator', () => {
  it('follows operator precedence', () => {
    expect(ev('2+3*4')).toBe('14');
    expect(ev('(2+3)*4')).toBe('20');
    expect(ev('2^3^2')).toBe('512');
    expect(ev('-2^2')).toBe('-4');
    expect(ev('10/4')).toBe('2.5');
    expect(ev('0.1+0.2')).toBe('0.3');
  });
  it('supports functions, constants, factorial, percent and implicit multiplication', () => {
    expect(ev('sin(30)')).toBe('0.5');
    expect(ev('cos(pi)', 'rad')).toBe('-1');
    expect(ev('2pi', 'rad')).toBe(formatResult(2 * Math.PI));
    expect(ev('sqrt(16)+5!')).toBe('124');
    expect(ev('50%*80')).toBe('40');
    expect(ev('3(4+1)')).toBe('15');
    expect(ev('log(1000)+ln(e)')).toBe('4');
    expect(ev('ans*2', 'deg', 21)).toBe('42');
    expect(ev('12×3÷4−1')).toBe('8');
  });
  it('reports clear errors', () => {
    expect(() => evaluate('1/0')).toThrow(/divide by zero/);
    expect(() => evaluate('2+')).toThrow(/Incomplete/);
    expect(() => evaluate('(2+3')).toThrow(/Missing \)/);
    expect(() => evaluate('foo(2)')).toThrow(/Unknown name/);
    expect(() => evaluate('sqrt(-1)')).toThrow(/negative/);
  });
});
