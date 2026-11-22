import { contrast, normaliseTheme, PRESETS, resolvePalette, themeProblems } from './theme.js';

describe('website theme', () => {
  it('ships presets that all pass the readability rules', () => {
    for (const [key, preset] of Object.entries(PRESETS)) {
      expect(themeProblems(preset.palette), key).toEqual([]);
    }
  });

  it('keeps the original preset equal to the design tokens in globals.css', () => {
    expect(PRESETS.original.palette).toMatchObject({ canvas: '#f7f4ee', ink: '#12161c', gold: '#a9834c', night: '#0c1015' });
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
  });

  it('reports unreadable custom colours on the right fields', () => {
    const palette = { ...PRESETS.original.palette, ink: '#d9d4cc', night: '#8a8a8a' };
    const paths = themeProblems(palette).map((p) => p.path);
    expect(paths).toEqual(expect.arrayContaining(['data.ink', 'data.night']));
  });

  it('uses the preset colours unless "custom", and saving a preset stores its colours', () => {
    expect(resolvePalette({ preset: 'navy', ink: '#ff0000' }).ink).toBe(PRESETS.navy.palette.ink);
    expect(resolvePalette({ preset: 'custom', ink: '#101010' }).ink).toBe('#101010');
    expect(normaliseTheme({ preset: 'forest', ink: '#ff0000' }).ink).toBe(PRESETS.forest.palette.ink);
    expect(normaliseTheme({ preset: 'custom', ink: '#101010' }).ink).toBe('#101010');
  });
});
