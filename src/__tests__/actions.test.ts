import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Shape } from '../types';

// actions.ts pulls in the store and text modules, which touch window,
// localStorage and a canvas at load time. Stub just enough for the import;
// the functions under test (bbox, translate, isArrow) are pure.
let bbox: typeof import('../actions').bbox;
let translate: typeof import('../actions').translate;
let isArrow: typeof import('../actions').isArrow;

beforeAll(async () => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout, innerWidth: 1000, innerHeight: 800 });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}) }), addEventListener: () => {} });
  ({ bbox, translate, isArrow } = await import('../actions'));
});

const shape = (p: Partial<Shape>): Shape => ({ id: 's', kind: 'rect', x: 0, y: 0, w: 10, h: 10, ...p }) as Shape;

describe('bbox', () => {
  it('returns a zero rect for no input', () => {
    expect(bbox([])).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });

  it('returns the rect itself for a single rect', () => {
    expect(bbox([{ x: 5, y: 6, w: 7, h: 8 }])).toEqual({ x: 5, y: 6, w: 7, h: 8 });
  });

  it('spans several rects, including negative coordinates', () => {
    const r = bbox([
      { x: 0, y: 0, w: 10, h: 10 },
      { x: -20, y: 30, w: 5, h: 5 },
      { x: 40, y: -10, w: 10, h: 10 },
    ]);
    expect(r).toEqual({ x: -20, y: -10, w: 70, h: 45 });
  });
});

describe('translate', () => {
  it('moves an ordinary shape and leaves the original untouched', () => {
    const s = shape({ x: 10, y: 20 });
    expect(translate(s, 5, -7)).toMatchObject({ x: 15, y: 13, w: 10, h: 10 });
    expect(s.x).toBe(10);
  });

  it('moves loose arrow ends but not attached ends, and shifts the via run', () => {
    const arrow = shape({
      kind: 'arrow',
      from: { id: 'box', x: 1, y: 2 },
      to: { x: 100, y: 50 },
      via: { axis: 'x', v: 60 },
    });
    const moved = translate(arrow, 10, 20);
    expect(moved.from).toEqual({ id: 'box', x: 1, y: 2 });
    expect(moved.to).toEqual({ x: 110, y: 70 });
    expect(moved.via).toEqual({ axis: 'x', v: 70 });
    expect(translate({ ...arrow, via: { axis: 'y', v: 60 } }, 10, 20).via).toEqual({ axis: 'y', v: 80 });
  });

  it('treats an arrow with no ends like a plain shape', () => {
    expect(translate(shape({ kind: 'arrow', x: 1, y: 1 }), 2, 3)).toMatchObject({ x: 3, y: 4 });
  });
});

describe('isArrow', () => {
  it('is true only for arrows', () => {
    expect(isArrow(shape({ kind: 'arrow' }))).toBe(true);
    expect(isArrow(shape({ kind: 'rect' }))).toBe(false);
  });
});
