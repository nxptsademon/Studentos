/** Shared AudioContext (created on first user gesture) and a short chime. */
let ctx: AudioContext | null = null;

export function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function chime(kind: 'done' | 'soft' = 'soft'): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const notes = kind === 'done' ? [659.3, 784, 1046.5] : [880];
  notes.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const st = t + i * 0.14;
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(0.15, st + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.6);
    o.connect(g).connect(ac.destination);
    o.start(st);
    o.stop(st + 0.65);
  });
}
