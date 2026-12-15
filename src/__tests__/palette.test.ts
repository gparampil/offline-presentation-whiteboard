import { describe, expect, it } from 'vitest';
import { CANVAS, colorRef, HUES, INK, resolve, SHADES } from '../palette';
import type { Theme } from '../types';

const themes: Theme[] = ['light', 'dark'];

describe('palette', () => {
  it('formats a colour reference as hue-shade', () => {
    expect(colorRef('teal', 3)).toBe('teal-3');
  });

  it('has 10 hues and 5 shades', () => {
    expect(HUES).toHaveLength(10);
    expect(SHADES).toHaveLength(5);
  });

  it('resolves every hue x shade to a 7-char hex colour in both themes', () => {
    for (const theme of themes) {
      for (const hue of HUES) {
        for (const shade of SHADES) {
          expect(resolve(colorRef(hue.name, shade), theme)).toMatch(/^#[0-9a-f]{6}$/);
        }
      }
    }
  });

  it('gives a different colour in dark and light for the same reference', () => {
    for (const hue of HUES) {
      for (const shade of SHADES) {
        const ref = colorRef(hue.name, shade);
        expect(resolve(ref, 'dark')).not.toBe(resolve(ref, 'light'));
      }
    }
  });

  it('keeps ink theme-aware and passes none through', () => {
    expect(resolve('ink', 'dark')).toBe(INK.dark);
    expect(resolve('ink', 'light')).toBe(INK.light);
    expect(resolve('none', 'dark')).toBe('none');
  });

  it('falls back to grey for an unknown hue and clamps shade to 0..4', () => {
    expect(resolve('nope-2', 'light')).toBe(resolve('gray-2', 'light'));
    expect(resolve('red-99', 'dark')).toBe(resolve('red-4', 'dark'));
    expect(resolve('red--3', 'dark')).toBe(resolve('red-0', 'dark'));
  });

  it('makes shade 0 quieter than shade 4 against the canvas', () => {
    const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    for (const theme of themes) {
      const canvas = lum(CANVAS[theme]);
      const quiet = Math.abs(lum(resolve('gray-0', theme)) - canvas);
      const loud = Math.abs(lum(resolve('gray-4', theme)) - canvas);
      expect(quiet).toBeLessThan(loud);
    }
  });
});
