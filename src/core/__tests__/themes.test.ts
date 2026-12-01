import { describe, expect, it } from 'vitest';
import { exportTheme, importTheme, PRESETS } from '../themes';

describe('themes', () => {
  it('round-trips a theme file and rejects other JSON', () => {
    const t = PRESETS[3]!;
    const back = importTheme(exportTheme(t), () => 'new');
    expect(back).toMatchObject({ id: 'new', name: t.name, theme: t.theme, accent: t.accent });
    expect(back.look.bgDark).toBe(t.look.bgDark);
    expect(() => importTheme('{"hello":1}', () => 'x')).toThrow(/not a StudentOS theme/);
  });
});
