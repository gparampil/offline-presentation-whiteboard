import { describe, expect, it } from 'vitest';
import { endAt, headLength, headPoints } from '../connect';
import type { Shape } from '../types';

const box = (id: string, x: number, y: number, w: number, h: number, kind: Shape['kind'] = 'rect'): Shape =>
  ({ id, kind, x, y, w, h }) as Shape;

describe('headLength', () => {
  it('grows with stroke width', () => {
    expect(headLength(4)).toBeGreaterThan(headLength(2));
    expect(headLength(2)).toBe(12);
  });
});

describe('headPoints', () => {
  it('returns a three-point triangle with the tip first', () => {
    const pts = headPoints({ x: 10, y: 0 }, { x: 1, y: 0 }, 2);
    expect(pts).toBe('10,0 -2,5.8 -2,-5.8');
  });

  it('rotates with the direction (heading down)', () => {
    const pts = headPoints({ x: 0, y: 10 }, { x: 0, y: 1 }, 2);
    expect(pts).toBe('0,10 -5.8,-2 5.8,-2');
  });

  it('widens the head for thicker strokes', () => {
    const half = (s: string) => {
      const [, a, b] = s.split(' ').map((p) => p.split(',').map(Number));
      return Math.abs(a[1] - b[1]) / 2;
    };
    const thin = half(headPoints({ x: 0, y: 0 }, { x: 1, y: 0 }, 1));
    const thick = half(headPoints({ x: 0, y: 0 }, { x: 1, y: 0 }, 5));
    expect(thick).toBeGreaterThan(thin);
  });
});

describe('endAt', () => {
  const shapes = [box('a', 0, 0, 100, 100)];

  it('returns a loose end when nothing is near', () => {
    expect(endAt({ x: 500, y: 500 }, shapes, 1)).toEqual({ x: 500, y: 500 });
  });

  it('attaches without a side when dropped well inside a shape', () => {
    expect(endAt({ x: 50, y: 50 }, shapes, 1)).toEqual({ id: 'a', x: 50, y: 50 });
  });

  it('snaps to the nearest side near an edge, centred when close to the middle', () => {
    expect(endAt({ x: 2, y: 50 }, shapes, 1)).toEqual({ id: 'a', side: 'w', t: 0.5, x: 2, y: 50 });
    expect(endAt({ x: 50, y: -5 }, shapes, 1)).toMatchObject({ id: 'a', side: 'n' });
  });

  it('clamps the attach fraction to 0.1..0.9', () => {
    expect(endAt({ x: 99, y: 1 }, shapes, 1)).toMatchObject({ side: 'n', t: 0.9 });
  });

  it('ignores arrows and the excluded shape, and prefers the topmost shape', () => {
    const arrow = box('arr', 0, 0, 100, 100, 'arrow');
    expect(endAt({ x: 50, y: 50 }, [...shapes, arrow], 1)).toMatchObject({ id: 'a' });
    expect(endAt({ x: 50, y: 50 }, shapes, 1, 'a')).toEqual({ x: 50, y: 50 });
    const stacked = [...shapes, box('b', 0, 0, 100, 100)];
    expect(endAt({ x: 50, y: 50 }, stacked, 1)).toMatchObject({ id: 'b' });
  });
});
