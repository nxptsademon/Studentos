/** Short, collision-resistant ids for client-side records. */
export function uid(): string {
  const rand = typeof crypto !== 'undefined' && 'getRandomValues' in crypto
    ? Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('')
    : Math.random().toString(36).slice(2);
  return rand.slice(0, 9) + Date.now().toString(36).slice(-3);
}

/** Deterministic PRNG (LCG) so sample data is stable between launches. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}
