import type { End, Pt, Rect, Route, Shape, Side } from './types';

/** Distance an arrow travels straight out of a shape before it may turn. */
const STUB = 22;
const RADIUS = 16;

export const DIRS: Record<Side, Pt> = {
  n: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  s: { x: 0, y: 1 },
  w: { x: -1, y: 0 },
};

export interface Seg {
  a: Pt;
  b: Pt;
  axis: 'x' | 'y';
}

export interface Geo {
  d: string;
  /** Polyline following the path, for bounds and the label position */
  pts: Pt[];
  start: Pt;
  end: Pt;
  startDir: Pt;
  endDir: Pt;
  label: Pt;
  /** Elbow runs the user may drag sideways */
  segs: Seg[];
  route: Route;
}

const cache = new Map<string, Geo>();
export const geoOf = (id: string) => cache.get(id);

const add = (p: Pt, d: Pt, k = 1): Pt => ({ x: p.x + d.x * k, y: p.y + d.y * k });
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const unit = (a: Pt, b: Pt): Pt => {
  const l = dist(a, b);
  return l < 1e-6 ? { x: 1, y: 0 } : { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
};
const n2 = (v: number) => Math.round(v * 100) / 100;
const P = (p: Pt) => `${n2(p.x)} ${n2(p.y)}`;

export const headLength = (strokeWidth: number) => 7 + strokeWidth * 2.5;

/** Filled triangle for an arrowhead whose tip is at `tip`, travelling along `dir`. */
export function headPoints(tip: Pt, dir: Pt, strokeWidth: number): string {
  const len = headLength(strokeWidth);
  const half = 3 + strokeWidth * 1.4;
  const base = add(tip, dir, -len);
  const nx = -dir.y;
  const ny = dir.x;
  return [tip, { x: base.x + nx * half, y: base.y + ny * half }, { x: base.x - nx * half, y: base.y - ny * half }]
    .map((p) => `${n2(p.x)},${n2(p.y)}`)
    .join(' ');
}

// ---- attachment ------------------------------------------------------------

function sidePoint(r: Rect, side: Side, t: number): Pt {
  switch (side) {
    case 'n':
      return { x: r.x + r.w * t, y: r.y };
    case 's':
      return { x: r.x + r.w * t, y: r.y + r.h };
    case 'w':
      return { x: r.x, y: r.y + r.h * t };
    default:
      return { x: r.x + r.w, y: r.y + r.h * t };
  }
}

/** The point on the shape's real outline behind a bounding-box side point. */
function outlinePoint(s: Shape, side: Side, t: number): Pt {
  const p = sidePoint(s, side, t);
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  const vertical = side === 'n' || side === 's';
  const sign = side === 'n' || side === 'w' ? -1 : 1;
  if (s.kind === 'ellipse') {
    if (vertical) {
      const k = (p.x - cx) / (s.w / 2 || 1);
      return { x: p.x, y: cy + sign * (s.h / 2) * Math.sqrt(Math.max(0, 1 - k * k)) };
    }
    const k = (p.y - cy) / (s.h / 2 || 1);
    return { x: cx + sign * (s.w / 2) * Math.sqrt(Math.max(0, 1 - k * k)), y: p.y };
  }
  if (s.kind === 'diamond') {
    if (vertical) {
      return { x: p.x, y: cy + sign * (s.h / 2) * (1 - Math.abs(p.x - cx) / (s.w / 2 || 1)) };
    }
    return { x: cx + sign * (s.w / 2) * (1 - Math.abs(p.y - cy) / (s.h / 2 || 1)), y: p.y };
  }
  return p;
}

/** The side of `r` that faces `other`. */
function facingSide(r: Rect, other: Rect): Side {
  const gapX = Math.max(other.x - (r.x + r.w), r.x - (other.x + other.w), 0);
  const gapY = Math.max(other.y - (r.y + r.h), r.y - (other.y + other.h), 0);
  const dx = other.x + other.w / 2 - (r.x + r.w / 2);
  const dy = other.y + other.h / 2 - (r.y + r.h / 2);
  const horizontal = gapX === 0 && gapY === 0 ? Math.abs(dx) > Math.abs(dy) : gapX >= gapY;
  return horizontal ? (dx >= 0 ? 'e' : 'w') : dy >= 0 ? 's' : 'n';
}

interface Resolved {
  /** Where the line meets the shape */
  p: Pt;
  /** The same point on the bounding box, from which clearance is measured */
  box: Pt;
  dir: Pt | null;
  rect: Rect | null;
}

function resolveEnd(e: End, shape: Shape | undefined, other: Rect): Resolved {
  if (!shape) return { p: { x: e.x, y: e.y }, box: { x: e.x, y: e.y }, dir: null, rect: null };
  const side = e.side ?? facingSide(shape, other);
  const t = e.side ? (e.t ?? 0.5) : 0.5;
  return { p: outlinePoint(shape, side, t), box: sidePoint(shape, side, t), dir: DIRS[side], rect: shape };
}

/** What an arrow end dropped at `w` should attach to, if anything. */
export function endAt(w: Pt, shapes: Shape[], zoom: number, exclude?: string): End {
  const pad = 10 / zoom;
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (s.kind === 'arrow' || s.id === exclude) continue;
    if (w.x < s.x - pad || w.x > s.x + s.w + pad || w.y < s.y - pad || w.y > s.y + s.h + pad) continue;
    // Dropping well inside the shape lets the arrow pick the facing side itself.
    const ix = s.w * 0.28;
    const iy = s.h * 0.28;
    const inside = w.x > s.x + ix && w.x < s.x + s.w - ix && w.y > s.y + iy && w.y < s.y + s.h - iy;
    if (inside || s.kind === 'text') return { id: s.id, x: w.x, y: w.y };
    const gaps: [Side, number][] = [
      ['n', Math.abs(w.y - s.y)],
      ['s', Math.abs(w.y - (s.y + s.h))],
      ['w', Math.abs(w.x - s.x)],
      ['e', Math.abs(w.x - (s.x + s.w))],
    ];
    const side = gaps.sort((a, b) => a[1] - b[1])[0][0];
    let t = side === 'n' || side === 's' ? (w.x - s.x) / (s.w || 1) : (w.y - s.y) / (s.h || 1);
    t = Math.min(0.9, Math.max(0.1, t));
    if (Math.abs(t - 0.5) < 0.12) t = 0.5;
    return { id: s.id, side, t, x: w.x, y: w.y };
  }
  return { x: w.x, y: w.y };
}

// ---- routing ---------------------------------------------------------------

function simplify(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && dist(last, p) < 0.5) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1];
    const b = out[i];
    const c = out[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    // Drop a point only when it lies between its neighbours, never at a U-turn.
    if (sameX && (b.y - a.y) * (c.y - b.y) >= 0) out.splice(i, 1);
    else if (sameY && (b.x - a.x) * (c.x - b.x) >= 0) out.splice(i, 1);
  }
  return out;
}

function crosses(a: Pt, b: Pt, r: Rect): boolean {
  const inset = 3;
  const x0 = r.x + inset;
  const x1 = r.x + r.w - inset;
  const y0 = r.y + inset;
  const y1 = r.y + r.h - inset;
  if (x1 <= x0 || y1 <= y0) return false;
  return (
    Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1
  );
}

/** Lower is better; Infinity for a path with a diagonal run. */
function cost(path: Pt[], rects: Rect[]): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) return Infinity;
    total += dist(a, b);
    for (const r of rects) if (crosses(a, b, r)) total += 2000;
    if (i > 0) {
      const p = path[i - 1];
      const dot = (a.x - p.x) * (b.x - a.x) + (a.y - p.y) * (b.y - a.y);
      if (dot < -0.5) total += 3000; // doubling back on itself
    }
  }
  return total + (path.length - 2) * 30;
}

/**
 * Orthogonal route between two ends. It tries a small fixed set of sensible
 * shapes (straight, L, Z through the gap, U around the outside) and keeps the
 * cheapest, so the result is stable and predictable as shapes move.
 */
function elbow(A: Resolved, B: Resolved, via?: Shape['via']): Pt[] {
  const rects = [A.rect, B.rect].filter((r): r is Rect => !!r);
  // Shapes that sit close together get shorter stubs so the two never cross.
  let stub = STUB;
  if (A.rect && B.rect) {
    const gapX = Math.max(B.rect.x - (A.rect.x + A.rect.w), A.rect.x - (B.rect.x + B.rect.w), 0);
    const gapY = Math.max(B.rect.y - (A.rect.y + A.rect.h), A.rect.y - (B.rect.y + B.rect.h), 0);
    stub = Math.max(6, Math.min(STUB, Math.max(gapX, gapY) / 2));
  }
  const a = A.dir ? add(A.box, A.dir, stub) : A.p;
  const b = B.dir ? add(B.box, B.dir, stub) : B.p;

  let mids: Pt[][];
  if (via) {
    mids =
      via.axis === 'x'
        ? [[{ x: via.v, y: a.y }, { x: via.v, y: b.y }]]
        : [[{ x: a.x, y: via.v }, { x: b.x, y: via.v }]];
  } else {
    const allX = [a.x, b.x, ...rects.flatMap((r) => [r.x, r.x + r.w])];
    const allY = [a.y, b.y, ...rects.flatMap((r) => [r.y, r.y + r.h])];
    const xs: number[] = [];
    const ys: number[] = [];
    if (A.rect && B.rect) {
      // The middle of the clear gap between the two shapes reads best.
      if (A.rect.x + A.rect.w < B.rect.x) xs.push((A.rect.x + A.rect.w + B.rect.x) / 2);
      if (B.rect.x + B.rect.w < A.rect.x) xs.push((B.rect.x + B.rect.w + A.rect.x) / 2);
      if (A.rect.y + A.rect.h < B.rect.y) ys.push((A.rect.y + A.rect.h + B.rect.y) / 2);
      if (B.rect.y + B.rect.h < A.rect.y) ys.push((B.rect.y + B.rect.h + A.rect.y) / 2);
    }
    xs.push((a.x + b.x) / 2, Math.min(...allX) - STUB, Math.max(...allX) + STUB);
    ys.push((a.y + b.y) / 2, Math.min(...allY) - STUB, Math.max(...allY) + STUB);
    mids = [
      [],
      ...xs.map((x) => [{ x, y: a.y }, { x, y: b.y }]),
      ...ys.map((y) => [{ x: a.x, y }, { x: b.x, y }]),
      [{ x: a.x, y: b.y }],
      [{ x: b.x, y: a.y }],
    ];
  }

  let best: Pt[] | null = null;
  let bestCost = Infinity;
  for (const mid of mids) {
    const path = simplify([A.p, a, ...mid, b, B.p]);
    const c = cost(path, rects);
    if (c < bestCost) {
      bestCost = c;
      best = path;
    }
  }
  return best ?? [A.p, B.p];
}

/** Polyline to SVG path with each corner replaced by a true circular arc. */
function roundedPath(pts: Pt[]): string {
  let d = `M${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    const r = Math.min(RADIUS, dist(prev, cur) / 2, dist(cur, next) / 2);
    const u1 = unit(prev, cur);
    const u2 = unit(cur, next);
    const sweep = u1.x * u2.y - u1.y * u2.x > 0 ? 1 : 0;
    d += `L${P(add(cur, u1, -r))}A${n2(r)} ${n2(r)} 0 0 ${sweep} ${P(add(cur, u2, r))}`;
  }
  return d + `L${P(pts[pts.length - 1])}`;
}

function sample(fn: (t: number) => Pt, steps = 24): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));
}

function halfway(pts: Pt[]): Pt {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  let run = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (run <= l && l > 0) return add(pts[i - 1], unit(pts[i - 1], pts[i]), run);
    run -= l;
  }
  return pts[0];
}

function geometry(s: Shape, A: Resolved, B: Resolved, route: Route): Geo {
  const heads = s.heads ?? 'end';
  const head = headLength(s.strokeWidth) - 1;
  const span = dist(A.p, B.p);
  const trimEnd = heads === 'none' ? 0 : Math.min(head, span / 3);
  const trimStart = heads === 'both' ? Math.min(head, span / 3) : 0;
  const base = { start: A.p, end: B.p, route, segs: [] as Seg[] };

  if (route === 'elbow') {
    const pts = elbow(A, B, s.via);
    const startDir = unit(pts[0], pts[1]);
    const endDir = unit(pts[pts.length - 2], pts[pts.length - 1]);
    const line = [...pts];
    line[0] = add(pts[0], startDir, Math.min(trimStart, dist(pts[0], pts[1]) - 1));
    const last = pts.length - 1;
    line[last] = add(pts[last], endDir, -Math.min(trimEnd, dist(pts[last - 1], pts[last]) - 1));
    const segs: Seg[] = [];
    for (let i = 1; i < pts.length - 2; i++) {
      segs.push({ a: pts[i], b: pts[i + 1], axis: Math.abs(pts[i].x - pts[i + 1].x) < 0.5 ? 'x' : 'y' });
    }
    return { ...base, d: roundedPath(line), pts, startDir, endDir, label: halfway(pts), segs };
  }

  if (route === 'curve') {
    const k = Math.min(180, Math.max(30, span * 0.45));
    // A loose end leaves along whichever axis faces the other end, so it still sweeps in an S.
    const toward = (a: Pt, b: Pt): Pt =>
      Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
        ? { x: Math.sign(b.x - a.x) || 1, y: 0 }
        : { x: 0, y: Math.sign(b.y - a.y) || 1 };
    const aDir = A.dir ?? toward(A.p, B.p);
    const bDir = B.dir ?? toward(B.p, A.p);
    const c1 = add(A.p, aDir, k);
    const c2 = add(B.p, bDir, k);
    const startDir = aDir;
    const endDir = { x: -bDir.x, y: -bDir.y };
    const p0 = add(A.p, startDir, trimStart);
    const p3 = add(B.p, endDir, -trimEnd);
    const pts = sample((t) => {
      const m = 1 - t;
      return {
        x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p3.x,
        y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p3.y,
      };
    });
    return { ...base, d: `M${P(p0)}C${P(c1)} ${P(c2)} ${P(p3)}`, pts, startDir, endDir, label: halfway(pts) };
  }

  // straight, optionally bowed through a hand-placed midpoint
  const bend = s.bend ?? 0;
  if (!bend) {
    const dir = unit(A.p, B.p);
    const p0 = add(A.p, dir, trimStart);
    const p1 = add(B.p, dir, -trimEnd);
    return {
      ...base,
      d: `M${P(p0)}L${P(p1)}`,
      pts: [A.p, B.p],
      startDir: dir,
      endDir: dir,
      label: { x: (A.p.x + B.p.x) / 2, y: (A.p.y + B.p.y) / 2 },
    };
  }
  const chord = unit(A.p, B.p);
  const c = {
    x: (A.p.x + B.p.x) / 2 - chord.y * 2 * bend,
    y: (A.p.y + B.p.y) / 2 + chord.x * 2 * bend,
  };
  const startDir = unit(A.p, c);
  const endDir = unit(c, B.p);
  const p0 = add(A.p, startDir, trimStart);
  const p2 = add(B.p, endDir, -trimEnd);
  const pts = sample((t) => {
    const m = 1 - t;
    return {
      x: m * m * p0.x + 2 * m * t * c.x + t * t * p2.x,
      y: m * m * p0.y + 2 * m * t * c.y + t * t * p2.y,
    };
  });
  return { ...base, d: `M${P(p0)}Q${P(c)} ${P(p2)}`, pts, startDir, endDir, label: pts[12] };
}

/**
 * Recompute every arrow against the shapes it is attached to. Arrows whose
 * path did not change keep their identity so they are not redrawn.
 */
export function syncArrows(shapes: Shape[]): Shape[] {
  if (!shapes.some((s) => s.kind === 'arrow')) return shapes;
  const byId = new Map(shapes.filter((s) => s.kind !== 'arrow').map((s) => [s.id, s]));
  let changed = false;

  const out = shapes.map((s) => {
    if (s.kind !== 'arrow' || !s.from || !s.to) return s;
    const fs = s.from.id ? byId.get(s.from.id) : undefined;
    const ts = s.to.id ? byId.get(s.to.id) : undefined;
    const fRect: Rect = fs ?? { x: s.from.x, y: s.from.y, w: 0, h: 0 };
    const tRect: Rect = ts ?? { x: s.to.x, y: s.to.y, w: 0, h: 0 };
    const A = resolveEnd(s.from, fs, tRect);
    const B = resolveEnd(s.to, ts, fRect);
    const route: Route = s.route ?? (fs || ts ? 'elbow' : 'straight');
    const geo = geometry(s, A, B, route);
    cache.set(s.id, geo);

    const lost = (s.from.id && !fs) || (s.to.id && !ts);
    if (s.d === geo.d && !lost) return s;
    changed = true;
    const xs = geo.pts.map((p) => p.x);
    const ys = geo.pts.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    // An end whose shape was deleted stays where it was, now loose.
    const keep = (e: End, shape: Shape | undefined, p: Pt): End =>
      shape ? { ...e, x: p.x, y: p.y } : { x: e.x, y: e.y };
    return {
      ...s,
      from: keep(s.from, fs, A.p),
      to: keep(s.to, ts, B.p),
      x,
      y,
      w: Math.max(...xs) - x,
      h: Math.max(...ys) - y,
      d: geo.d,
    };
  });
  return changed ? out : shapes;
}
