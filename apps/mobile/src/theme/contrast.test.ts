import { contrastRatio } from './contrast';
import { colors, ColorScheme } from './tokens';

describe('contraste de la paleta (WCAG AA)', () => {
  it('blanco sobre negro es 21:1', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 0);
  });

  for (const scheme of ['light', 'dark'] as ColorScheme[]) {
    const c = colors[scheme];
    describe(`modo ${scheme}`, () => {
      const textPairs: [string, string, string][] = [
        ['text / background', c.text, c.background],
        ['text / surface', c.text, c.surface],
        ['textMuted / background', c.textMuted, c.background],
        ['textMuted / surface', c.textMuted, c.surface],
        ['primary / background', c.primary, c.background],
        ['onPrimary / primary', c.onPrimary, c.primary],
        ['danger / background', c.danger, c.background],
        ['success / background', c.success, c.background],
      ];
      it.each(textPairs)('%s cumple 4.5:1 para texto', (_name, fg, bg) => {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      });

      it('el borde de los campos cumple 3:1', () => {
        expect(contrastRatio(c.border, c.background)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(c.border, c.surface)).toBeGreaterThanOrEqual(3);
      });
    });
  }
});
