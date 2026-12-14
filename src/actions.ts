import { change, get, newId, set } from './store';
import { fitText } from './text';
import type { End, Rect, Shape, StyleProps, View } from './types';

export function bbox(rects: Rect[]): Rect {
  if (!rects.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const r = Math.max(...rects.map((s) => s.x + s.w));
  const b = Math.max(...rects.map((s) => s.y + s.h));
  return { x, y, w: r - x, h: b - y };
}

export const selected = () => {
  const s = get();
  return s.shapes.filter((sh) => s.selection.includes(sh.id));
};

/** A shape plus everything grouped with it. */
export function withGroup(id: string): string[] {
  const shapes = get().shapes;
  const g = shapes.find((s) => s.id === id)?.groupId;
  return g ? shapes.filter((s) => s.groupId === g).map((s) => s.id) : [id];
}

// ---- view ----------------------------------------------------------------

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
let raf = 0;

function tween(frame: (t: number) => View) {
  cancelAnimationFrame(raf);
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / 170);
    set({ view: frame(1 - (1 - k) ** 3) });
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

/** Zoom keeping the given screen point (default: window centre) fixed. */
export function zoomTo(zoom: number, anchor?: { x: number; y: number }, animate = true) {
  const from = get().view;
  const a = anchor ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const target = clampZoom(zoom);
  const at = (z: number): View => ({
    zoom: z,
    x: a.x - (a.x - from.x) * (z / from.zoom),
    y: a.y - (a.y - from.y) * (z / from.zoom),
  });
  if (!animate) {
    cancelAnimationFrame(raf);
    set({ view: at(target) });
  } else {
    tween((t) => at(from.zoom * (target / from.zoom) ** t));
  }
}

export const zoomBy = (factor: number) => zoomTo(get().view.zoom * factor);

export function panBy(dx: number, dy: number) {
  cancelAnimationFrame(raf);
  const v = get().view;
  set({ view: { ...v, x: v.x + dx, y: v.y + dy } });
}

export function fitView() {
  const { shapes, view: from } = get();
  const W = window.innerWidth;
  const H = window.innerHeight;
  let to: View;
  if (!shapes.length) {
    to = { x: 0, y: 0, zoom: 1 };
  } else {
    const b = bbox(shapes);
    const pad = 96;
    const zoom = clampZoom(
      Math.min((W - pad * 2) / Math.max(b.w, 1), (H - pad * 2) / Math.max(b.h, 1), 2),
    );
    to = { zoom, x: W / 2 - (b.x + b.w / 2) * zoom, y: H / 2 - (b.y + b.h / 2) * zoom };
  }
  tween((t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    zoom: from.zoom + (to.zoom - from.zoom) * t,
  }));
}

// ---- editing -------------------------------------------------------------

export function deleteSelection() {
  const sel = get().selection;
  if (!sel.length) return;
  change((shapes) => shapes.filter((s) => !sel.includes(s.id)), { selection: [] });
}

export const isArrow = (s: Shape) => s.kind === 'arrow';

/** Move a shape. For arrows only loose ends move; attached ends follow their shapes. */
export function translate(s: Shape, dx: number, dy: number): Shape {
  if (!isArrow(s) || !s.from || !s.to) return { ...s, x: s.x + dx, y: s.y + dy };
  const move = (e: End): End => (e.id ? e : { ...e, x: e.x + dx, y: e.y + dy });
  return {
    ...s,
    from: move(s.from),
    to: move(s.to),
    via: s.via ? { ...s.via, v: s.via.v + (s.via.axis === 'x' ? dx : dy) } : undefined,
  };
}

function clone(shapes: Shape[], dx: number, dy: number): Shape[] {
  const groups = new Map<string, string>();
  const ids = new Map(shapes.map((s) => [s.id, newId()]));
  // A copied arrow stays attached only to shapes that were copied with it.
  const relink = (e?: End): End | undefined =>
    !e ? e : e.id && ids.has(e.id) ? { ...e, id: ids.get(e.id) } : { x: e.x, y: e.y };
  return shapes.map((s) => {
    let groupId = s.groupId;
    if (groupId) {
      if (!groups.has(groupId)) groups.set(groupId, newId());
      groupId = groups.get(groupId);
    }
    const copy = { ...s, id: ids.get(s.id)!, groupId, from: relink(s.from), to: relink(s.to), d: undefined };
    return translate(copy, dx, dy);
  });
}

export function duplicate(dx = 24, dy = 24): string[] {
  const copies = clone(selected(), dx, dy);
  if (!copies.length) return [];
  const ids = copies.map((c) => c.id);
  change((shapes) => [...shapes, ...copies], { selection: ids });
  return ids;
}

let clipboard: Shape[] = [];
let pasteCount = 0;

export function copy() {
  clipboard = selected();
  pasteCount = 0;
}

export function paste() {
  if (!clipboard.length) return;
  pasteCount++;
  const copies = clone(clipboard, 24 * pasteCount, 24 * pasteCount);
  change((shapes) => [...shapes, ...copies], { selection: copies.map((c) => c.id) });
}

export function selectAll() {
  set({ selection: get().shapes.map((s) => s.id), tool: 'select' });
}

export function nudge(dx: number, dy: number) {
  const sel = get().selection;
  change((shapes) => shapes.map((s) => (sel.includes(s.id) ? translate(s, dx, dy) : s)));
}

export function applyArrow(patch: Partial<Pick<Shape, 'route' | 'heads' | 'via' | 'bend'>>) {
  const sel = get().selection;
  change((shapes) => shapes.map((s) => (sel.includes(s.id) && isArrow(s) ? { ...s, ...patch } : s)));
}

export function applyStyle(patch: Partial<StyleProps>) {
  const s = get();
  const colours = [patch.fill, patch.stroke, patch.textColor].filter(
    (c): c is string => !!c && c !== 'none' && c !== 'ink',
  );
  const recent = [...colours, ...s.recent.filter((c) => !colours.includes(c))].slice(0, 10);
  change(
    (shapes) => shapes.map((sh) => (s.selection.includes(sh.id) ? fitText({ ...sh, ...patch }) : sh)),
    { style: { ...s.style, ...patch }, recent },
  );
}

export type Order = 'front' | 'forward' | 'backward' | 'back';

export function reorder(how: Order) {
  const sel = get().selection;
  if (!sel.length) return;
  change((shapes) => {
    const picked = shapes.filter((s) => sel.includes(s.id));
    const rest = shapes.filter((s) => !sel.includes(s.id));
    if (how === 'front') return [...rest, ...picked];
    if (how === 'back') return [...picked, ...rest];
    const out = [...shapes];
    if (how === 'forward') {
      for (let i = out.length - 2; i >= 0; i--) {
        if (sel.includes(out[i].id) && !sel.includes(out[i + 1].id)) {
          [out[i], out[i + 1]] = [out[i + 1], out[i]];
        }
      }
    } else {
      for (let i = 1; i < out.length; i++) {
        if (sel.includes(out[i].id) && !sel.includes(out[i - 1].id)) {
          [out[i], out[i - 1]] = [out[i - 1], out[i]];
        }
      }
    }
    return out;
  });
}

export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export function align(how: Align) {
  const sel = selected().filter((s) => !isArrow(s));
  if (sel.length < 2) return;
  const b = bbox(sel);
  const ids = sel.map((s) => s.id);
  change((shapes) =>
    shapes.map((s) => {
      if (!ids.includes(s.id)) return s;
      switch (how) {
        case 'left':
          return { ...s, x: b.x };
        case 'center':
          return { ...s, x: b.x + (b.w - s.w) / 2 };
        case 'right':
          return { ...s, x: b.x + b.w - s.w };
        case 'top':
          return { ...s, y: b.y };
        case 'middle':
          return { ...s, y: b.y + (b.h - s.h) / 2 };
        default:
          return { ...s, y: b.y + b.h - s.h };
      }
    }),
  );
}

/** Equal gaps between three or more shapes along one axis. */
export function distribute(axis: 'x' | 'y') {
  const sel = selected().filter((s) => !isArrow(s));
  if (sel.length < 3) return;
  const size = axis === 'x' ? 'w' : 'h';
  const sorted = [...sel].sort((a, b) => a[axis] - b[axis]);
  const b = bbox(sel);
  const total = sorted.reduce((sum, s) => sum + s[size], 0);
  const gap = (b[size] - total) / (sorted.length - 1);
  const pos = new Map<string, number>();
  let cursor = b[axis];
  for (const s of sorted) {
    pos.set(s.id, cursor);
    cursor += s[size] + gap;
  }
  change((shapes) => shapes.map((s) => (pos.has(s.id) ? { ...s, [axis]: pos.get(s.id)! } : s)));
}

export function group() {
  const sel = get().selection;
  if (sel.length < 2) return;
  const groupId = newId();
  change((shapes) => shapes.map((s) => (sel.includes(s.id) ? { ...s, groupId } : s)));
}

export function ungroup() {
  const sel = get().selection;
  change((shapes) => shapes.map((s) => (sel.includes(s.id) ? { ...s, groupId: undefined } : s)));
}

export function toggleTheme() {
  set({ theme: get().theme === 'dark' ? 'light' : 'dark' });
}

/**
 * Presenting only hides the interface. It deliberately does not use the browser's
 * fullscreen mode, because Esc (used constantly while drawing) would drop out of it.
 * F11 gives a fullscreen that Esc leaves alone.
 */
export function togglePresenting() {
  set({ presenting: !get().presenting });
}
