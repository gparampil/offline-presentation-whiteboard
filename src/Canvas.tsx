import { useEffect, useRef, useState } from 'react';
import { bbox, duplicate, isArrow, panBy, translate, withGroup, zoomTo } from './actions';
import { DIRS, endAt, geoOf } from './connect';
import { ShapeView } from './ShapeView';
import { get, newId, record, set, useStore } from './store';
import { TextEditor } from './TextEditor';
import { fitText } from './text';
import type { End, Kind, Pt, Rect, Route, Shape, Side } from './types';

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HANDLE_CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};
const SIDES: Side[] = ['n', 'e', 's', 'w'];
const MIN_SIZE = 8;
const DEFAULT_SIZE: Record<Kind, [number, number]> = {
  rect: [168, 96],
  round: [168, 96],
  ellipse: [132, 132],
  diamond: [152, 112],
  text: [0, 0],
  arrow: [0, 0],
};

type Drag =
  | { type: 'pan'; last: Pt }
  | {
      type: 'move';
      sp: Pt;
      start: Pt;
      before: Shape[];
      orig: Map<string, Shape>;
      box: Rect | null;
      moved: boolean;
      recorded: boolean;
    }
  | { type: 'resize'; handle: Handle; before: Shape[]; orig: Map<string, Shape>; box: Rect; moved: boolean }
  | { type: 'marquee'; sp: Pt; base: string[] }
  | { type: 'create'; kind: Kind; sp: Pt; start: Pt }
  | { type: 'text'; at: Pt; id: string | null }
  | { type: 'arrow'; id: string; end: 'from' | 'to'; sp: Pt; before: Shape[]; creating: boolean; moved: boolean }
  | { type: 'via'; id: string; axis: 'x' | 'y'; before: Shape[]; moved: boolean }
  | { type: 'bend'; id: string; before: Shape[]; moved: boolean };

const toWorld = (p: Pt): Pt => {
  const v = get().view;
  return { x: (p.x - v.x) / v.zoom, y: (p.y - v.y) / v.zoom };
};

const overlaps = (a: Rect, b: Rect) =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/** Snap a moving box to the edges and centres of the other shapes. */
function snap(box: Rect, dx: number, dy: number, others: Shape[], zoom: number) {
  const reach = 6 / zoom;
  const best = (pos: number[], targets: number[]) => {
    let d: number | null = null;
    let line: number | undefined;
    for (const t of targets)
      for (const p of pos) {
        const diff = t - p;
        if (Math.abs(diff) < reach && (d === null || Math.abs(diff) < Math.abs(d))) {
          d = diff;
          line = t;
        }
      }
    return { d: d ?? 0, line };
  };
  const bx = best(
    [box.x + dx, box.x + dx + box.w / 2, box.x + dx + box.w],
    others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w]),
  );
  const by = best(
    [box.y + dy, box.y + dy + box.h / 2, box.y + dy + box.h],
    others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h]),
  );
  return { dx: dx + bx.d, dy: dy + by.d, gx: bx.line, gy: by.line };
}

function draftShape(kind: Kind, a: Pt, b: Pt, square: boolean): Shape {
  let w = Math.abs(b.x - a.x);
  let h = Math.abs(b.y - a.y);
  if (square) w = h = Math.max(w, h);
  const { style } = get();
  return {
    id: 'draft',
    kind,
    x: b.x < a.x ? a.x - w : a.x,
    y: b.y < a.y ? a.y - h : a.y,
    w,
    h,
    text: '',
    ...style,
  };
}

export function Canvas() {
  const shapes = useStore((s) => s.shapes);
  const selection = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const view = useStore((s) => s.view);
  const theme = useStore((s) => s.theme);
  const editingId = useStore((s) => s.editingId);
  const space = useStore((s) => s.space);
  const fontEpoch = useStore((s) => s.fontEpoch);
  const presenting = useStore((s) => s.presenting);

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [draft, setDraft] = useState<Shape | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const linking = tool === 'arrow' || tool === 'curve' || tool === 'line';

  // Wheel must be a non-passive listener so the browser's own zoom is suppressed.
  useEffect(() => {
    const svg = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = { x: e.clientX, y: e.clientY };
      const z = get().view.zoom;
      if (e.ctrlKey || e.metaKey) {
        // Touchpad pinch (and Ctrl+wheel)
        zoomTo(z * Math.exp(-e.deltaY * 0.01), at, false);
      } else if (e.deltaX === 0 && Math.abs(e.deltaY) >= 40 && e.deltaMode === 0) {
        // A mouse wheel notch
        zoomTo(z * Math.exp(-e.deltaY * 0.0016), at, false);
      } else if (e.deltaMode !== 0) {
        zoomTo(z * Math.exp(-e.deltaY * 0.05), at, false);
      } else {
        // Touchpad two-finger scroll
        panBy(-e.deltaX, -e.deltaY);
      }
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (!linking) setTarget(null);
  }, [linking]);

  const point = (e: React.PointerEvent | React.MouseEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** Add a new arrow starting at `from` and begin dragging its far end. */
  const startArrow = (from: End, w: Pt, sp: Pt, heads: 'end' | 'none', route?: Route) => {
    const s = get();
    const id = newId();
    const arrow: Shape = {
      ...draftShape('arrow', w, w, false),
      id,
      fill: 'none',
      stroke: s.style.stroke === 'none' ? 'ink' : s.style.stroke,
      fontSize: 14,
      bold: false,
      from,
      to: { x: w.x, y: w.y },
      heads,
      route,
    };
    drag.current = { type: 'arrow', id, end: 'to', sp, before: s.shapes, creating: true, moved: false };
    set({ shapes: [...s.shapes, arrow], selection: [] });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const svg = svgRef.current!;
    const sp = point(e);
    const w = toWorld(sp);
    const s = get();
    const target = e.target as Element;
    const attr = (name: string) => target.closest(`[${name}]`)?.getAttribute(name) ?? null;

    if (e.button === 1 || (e.button === 0 && (s.space || s.tool === 'hand'))) {
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      drag.current = { type: 'pan', last: { x: e.clientX, y: e.clientY } };
      setPanning(true);
      return;
    }
    if (e.button !== 0 || s.tool === 'laser') return;
    svg.setPointerCapture(e.pointerId);

    if (s.tool === 'text') {
      // Editing starts on release: starting it now lets this click's own focus change blur the editor.
      e.preventDefault();
      drag.current = { type: 'text', at: w, id: attr('data-id') };
      return;
    }
    if (s.tool === 'arrow' || s.tool === 'curve' || s.tool === 'line') {
      const from = e.ctrlKey ? { x: w.x, y: w.y } : endAt(w, s.shapes, s.view.zoom);
      startArrow(from, w, sp, s.tool === 'line' ? 'none' : 'end', s.tool === 'curve' ? 'curve' : undefined);
      return;
    }
    if (s.tool !== 'select') {
      drag.current = { type: 'create', kind: s.tool as Kind, sp, start: w };
      return;
    }

    const single = s.selection.length === 1 ? s.shapes.find((sh) => sh.id === s.selection[0]) : undefined;

    // ---- handles belonging to the one selected shape ----
    if (single) {
      const port = attr('data-port') as Side | null;
      if (port) {
        startArrow({ id: single.id, side: port, t: 0.5, x: w.x, y: w.y }, w, sp, 'end');
        return;
      }
      const end = attr('data-end') as 'from' | 'to' | null;
      if (end) {
        drag.current = { type: 'arrow', id: single.id, end, sp, before: s.shapes, creating: false, moved: false };
        return;
      }
      const seg = attr('data-seg') as 'x' | 'y' | null;
      if (seg) {
        drag.current = { type: 'via', id: single.id, axis: seg, before: s.shapes, moved: false };
        return;
      }
      if (attr('data-bend')) {
        drag.current = { type: 'bend', id: single.id, before: s.shapes, moved: false };
        return;
      }
    }

    const handle = attr('data-handle') as Handle | null;
    if (handle) {
      const picked = s.shapes.filter((sh) => s.selection.includes(sh.id) && !isArrow(sh));
      drag.current = {
        type: 'resize',
        handle,
        before: s.shapes,
        orig: new Map(picked.map((sh) => [sh.id, sh])),
        box: bbox(picked),
        moved: false,
      };
      return;
    }

    const id = attr('data-id');
    if (id) {
      const ids = withGroup(id);
      let sel = s.selection;
      if (e.shiftKey) {
        sel = sel.includes(id) ? sel.filter((x) => !ids.includes(x)) : [...sel, ...ids];
      } else if (!sel.includes(id)) {
        sel = ids;
      }
      set({ selection: sel });
      if (!sel.includes(id)) return;

      let before = s.shapes;
      let recorded = false;
      if (e.altKey) {
        duplicate(0, 0); // records its own undo step; the copies become the selection
        recorded = true;
        before = get().shapes;
      }
      const now = get();
      const picked = now.shapes.filter((sh) => now.selection.includes(sh.id));
      const boxes = picked.filter((sh) => !isArrow(sh));
      drag.current = {
        type: 'move',
        sp,
        start: w,
        before,
        orig: new Map(picked.map((sh) => [sh.id, sh])),
        box: boxes.length ? bbox(boxes) : null,
        moved: false,
        recorded,
      };
      return;
    }

    const base = e.shiftKey ? s.selection : [];
    set({ selection: base });
    drag.current = { type: 'marquee', sp, base };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const sp = point(e);
    const w = toWorld(sp);
    const s = get();
    if (!d) {
      if (s.tool === 'laser') return;
      if (s.tool === 'arrow' || s.tool === 'curve' || s.tool === 'line') {
        const id = endAt(w, s.shapes, s.view.zoom).id ?? null;
        if (id !== target) setTarget(id);
        return;
      }
      const id = (e.target as Element).closest?.('[data-id]')?.getAttribute('data-id') ?? null;
      if (id !== hover) setHover(id);
      return;
    }
    const patch = (id: string, fn: (sh: Shape) => Shape) =>
      set({ shapes: s.shapes.map((sh) => (sh.id === id ? fn(sh) : sh)) });

    switch (d.type) {
      case 'pan':
        panBy(e.clientX - d.last.x, e.clientY - d.last.y);
        d.last = { x: e.clientX, y: e.clientY };
        break;

      case 'move': {
        if (!d.moved && Math.hypot(sp.x - d.sp.x, sp.y - d.sp.y) < 3) return;
        d.moved = true;
        let dx = w.x - d.start.x;
        let dy = w.y - d.start.y;
        if (d.box && !e.ctrlKey) {
          const others = s.shapes.filter((sh) => !d.orig.has(sh.id) && !isArrow(sh));
          const sn = snap(d.box, dx, dy, others, s.view.zoom);
          dx = sn.dx;
          dy = sn.dy;
          setGuides({ x: sn.gx, y: sn.gy });
        }
        set({
          shapes: s.shapes.map((sh) => {
            const o = d.orig.get(sh.id);
            return o ? translate(o, dx, dy) : sh;
          }),
        });
        break;
      }

      case 'resize': {
        d.moved = true;
        const b = d.box;
        const h = d.handle;
        let l = b.x;
        let t = b.y;
        let r = b.x + b.w;
        let bt = b.y + b.h;
        if (h.includes('w')) l = Math.min(w.x, r - MIN_SIZE);
        if (h.includes('e')) r = Math.max(w.x, l + MIN_SIZE);
        if (h.includes('n')) t = Math.min(w.y, bt - MIN_SIZE);
        if (h.includes('s')) bt = Math.max(w.y, t + MIN_SIZE);
        if (e.shiftKey && h.length === 2 && b.w > 0 && b.h > 0) {
          const ratio = b.w / b.h;
          let nw = r - l;
          let nh = bt - t;
          if (nw / nh > ratio) nh = nw / ratio;
          else nw = nh * ratio;
          if (h.includes('w')) l = r - nw;
          else r = l + nw;
          if (h.includes('n')) t = bt - nh;
          else bt = t + nh;
        }
        const sx = b.w > 0 ? (r - l) / b.w : 1;
        const sy = b.h > 0 ? (bt - t) / b.h : 1;
        set({
          shapes: s.shapes.map((sh) => {
            const o = d.orig.get(sh.id);
            if (!o) return sh;
            return fitText({
              ...sh,
              x: l + (o.x - b.x) * sx,
              y: t + (o.y - b.y) * sy,
              w: o.w * sx,
              h: o.h * sy,
              auto: o.kind === 'text' && sx !== 1 ? false : o.auto,
            });
          }),
        });
        break;
      }

      case 'marquee': {
        const m: Rect = {
          x: Math.min(sp.x, d.sp.x),
          y: Math.min(sp.y, d.sp.y),
          w: Math.abs(sp.x - d.sp.x),
          h: Math.abs(sp.y - d.sp.y),
        };
        setMarquee(m);
        const a = toWorld({ x: m.x, y: m.y });
        const world: Rect = { x: a.x, y: a.y, w: m.w / s.view.zoom, h: m.h / s.view.zoom };
        const hit = s.shapes.filter((sh) => overlaps(sh, world)).flatMap((sh) => withGroup(sh.id));
        set({ selection: [...new Set([...d.base, ...hit])] });
        break;
      }

      case 'create':
        if (Math.hypot(sp.x - d.sp.x, sp.y - d.sp.y) >= 4) {
          setDraft(draftShape(d.kind, d.start, w, e.shiftKey));
        }
        break;

      case 'arrow': {
        if (!d.moved && Math.hypot(sp.x - d.sp.x, sp.y - d.sp.y) < 3) return;
        d.moved = true;
        const arrow = s.shapes.find((sh) => sh.id === d.id);
        if (!arrow?.from || !arrow.to) return;
        const other = d.end === 'to' ? arrow.from : arrow.to;
        let end: End = e.ctrlKey ? { x: w.x, y: w.y } : endAt(w, s.shapes, s.view.zoom, other.id);
        if (!end.id && e.shiftKey) {
          // Loose end: lock to 45 degree steps from the other end
          const ang = Math.round(Math.atan2(w.y - other.y, w.x - other.x) / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(w.x - other.x, w.y - other.y);
          end = { x: other.x + Math.cos(ang) * len, y: other.y + Math.sin(ang) * len };
        }
        setTarget(end.id ?? null);
        patch(d.id, (sh) => ({ ...sh, [d.end]: end, via: undefined }));
        break;
      }

      case 'via':
        d.moved = true;
        patch(d.id, (sh) => ({ ...sh, via: { axis: d.axis, v: d.axis === 'x' ? w.x : w.y } }));
        break;

      case 'bend': {
        d.moved = true;
        const arrow = s.shapes.find((sh) => sh.id === d.id);
        if (!arrow?.from || !arrow.to) return;
        const a = arrow.from;
        const b = arrow.to;
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        // Signed distance of the pointer from the straight line between the ends
        let bend = ((w.x - (a.x + b.x) / 2) * -(b.y - a.y) + (w.y - (a.y + b.y) / 2) * (b.x - a.x)) / len;
        if (Math.abs(bend) < 6 / s.view.zoom) bend = 0;
        patch(d.id, (sh) => ({ ...sh, bend }));
        break;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    setPanning(false);
    setMarquee(null);
    setGuides({});
    setTarget(null);
    if (!d) return;

    if (d.type === 'text') {
      // Clicking a shape or arrow labels it; clicking empty canvas starts free text.
      if (d.id) set({ selection: [d.id], editingId: d.id, editSeed: '', tool: 'select' });
      else startText(d.at);
      return;
    }

    if (d.type === 'move' && d.moved && !d.recorded) record(d.before);
    if ((d.type === 'resize' || d.type === 'via' || d.type === 'bend') && d.moved) record(d.before);

    if (d.type === 'arrow') {
      const s = get();
      const arrow = s.shapes.find((sh) => sh.id === d.id);
      const length = arrow?.from && arrow.to ? Math.hypot(arrow.to.x - arrow.from.x, arrow.to.y - arrow.from.y) : 0;
      if (d.creating && (!d.moved || length < 10 / s.view.zoom)) {
        // Too short to be meant: drop it without leaving an undo step.
        set({ shapes: d.before });
      } else if (d.moved) {
        record(d.before);
        if (d.creating) set({ selection: [d.id], tool: 'select' });
      }
    }

    if (d.type === 'create') {
      const s = get();
      const id = newId();
      let shape: Shape;
      if (draft && draft.w >= MIN_SIZE && draft.h >= MIN_SIZE) {
        shape = { ...draft, id };
      } else {
        // A plain click drops a sensibly sized shape centred on the cursor.
        const [w, h] = DEFAULT_SIZE[d.kind];
        shape = {
          ...draftShape(d.kind, d.start, d.start, false),
          id,
          x: d.start.x - w / 2,
          y: d.start.y - h / 2,
          w,
          h,
        };
      }
      setDraft(null);
      record();
      set({ shapes: [...s.shapes, shape], selection: [id], tool: 'select' });
    }
  };

  const startText = (w: Pt) => {
    const s = get();
    const id = newId();
    const shape = fitText({
      ...draftShape('text', w, w, false),
      id,
      stroke: 'none',
      fill: 'none',
      auto: true,
    });
    // Sit the first line's centre on the click point.
    shape.y = w.y - shape.h / 2;
    set({ shapes: [...s.shapes, shape], selection: [id], editingId: id, editSeed: '', tool: 'select' });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const s = get();
    if (s.tool !== 'select') return;
    // The click that follows a captured pointer targets the canvas itself, so hit-test by position.
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (under?.closest('[data-port],[data-end],[data-seg],[data-bend],[data-handle]')) return;
    const id = under?.closest('[data-id]')?.getAttribute('data-id');
    if (id) set({ selection: [id], editingId: id, editSeed: '' });
    else startText(toWorld(point(e)));
  };

  // ---- overlay geometry (screen space, so handles stay a constant size) ----
  const toScreen = (r: Rect): Rect => ({
    x: r.x * view.zoom + view.x,
    y: r.y * view.zoom + view.y,
    w: r.w * view.zoom,
    h: r.h * view.zoom,
  });
  const screenPt = (p: Pt): Pt => ({ x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y });

  const picked = shapes.filter((s) => selection.includes(s.id));
  const single = picked.length === 1 ? picked[0] : null;
  const arrow = single && isArrow(single) ? single : null;
  const arrowGeo = arrow ? geoOf(arrow.id) : undefined;
  const boxes = picked.filter((s) => !isArrow(s));
  const selBox = boxes.length ? toScreen(bbox(picked.length > 1 ? picked : boxes)) : null;
  const resizable = boxes.length > 0 && tool === 'select';
  const handles = single?.kind === 'text' ? (['e', 'w'] as Handle[]) : HANDLES;
  const editing = shapes.find((s) => s.id === editingId);
  const hovered = hover && !selection.includes(hover) ? shapes.find((s) => s.id === hover) : null;
  const targeted = target ? shapes.find((s) => s.id === target) : null;
  const grid = 24 * view.zoom;
  const busy = !!drag.current;

  const cursor = panning
    ? 'grabbing'
    : space || tool === 'hand'
      ? 'grab'
      : tool === 'laser'
        ? 'none'
        : tool === 'text'
        ? 'text'
        : tool !== 'select'
          ? 'crosshair'
          : 'default';

  const handlePos = (h: Handle, b: Rect): Pt => ({
    x: h.includes('w') ? b.x : h.includes('e') ? b.x + b.w : b.x + b.w / 2,
    y: h.includes('n') ? b.y : h.includes('s') ? b.y + b.h : b.y + b.h / 2,
  });

  /** Connection dots sit just outside each side of the selected shape. */
  const portPos = (side: Side, b: Rect): Pt => ({
    x: b.x + b.w / 2 + DIRS[side].x * (b.w / 2 + 20),
    y: b.y + b.h / 2 + DIRS[side].y * (b.h / 2 + 20),
  });

  return (
    <>
      <svg
        ref={svgRef}
        className="canvas"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern
            id="dots"
            width={grid}
            height={grid}
            patternUnits="userSpaceOnUse"
            x={view.x % grid}
            y={view.y % grid}
          >
            <circle cx={1} cy={1} r={Math.min(1.4, Math.max(0.7, view.zoom))} className="dot" />
          </pattern>
        </defs>
        {view.zoom >= 0.35 && !presenting && (
          <rect width="100%" height="100%" fill="url(#dots)" pointerEvents="none" />
        )}

        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          {shapes.map((s) => (
            <ShapeView
              key={s.id}
              shape={s}
              theme={theme}
              hideText={s.id === editingId}
              fontEpoch={fontEpoch}
            />
          ))}
          {draft && <ShapeView shape={draft} theme={theme} />}
          {/* highlight on the path of a hovered or selected arrow */}
          {[hovered, ...picked].map(
            (s) =>
              s &&
              isArrow(s) &&
              !presenting && (
                <path
                  key={s.id}
                  d={geoOf(s.id)?.d}
                  className="arrow-outline"
                  strokeWidth={s.strokeWidth + 5 / view.zoom}
                  pointerEvents="none"
                />
              ),
          )}
        </g>

        <g pointerEvents="none">
          {hovered && !isArrow(hovered) && tool === 'select' && !busy && !presenting && (
            <OutlineRect r={toScreen(hovered)} className="hover-outline" />
          )}
          {targeted && <OutlineRect r={toScreen(targeted)} className="target-outline" />}
          {picked.length > 1 &&
            boxes.map((s) => <OutlineRect key={s.id} r={toScreen(s)} className="member-outline" />)}
          {selBox && !editing && <OutlineRect r={selBox} className="selection-outline" />}
          {guides.x !== undefined && (
            <line
              className="guide"
              x1={guides.x * view.zoom + view.x}
              x2={guides.x * view.zoom + view.x}
              y1={0}
              y2="100%"
            />
          )}
          {guides.y !== undefined && (
            <line
              className="guide"
              y1={guides.y * view.zoom + view.y}
              y2={guides.y * view.zoom + view.y}
              x1={0}
              x2="100%"
            />
          )}
          {marquee && (
            <rect className="marquee" x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} />
          )}
        </g>

        {selBox &&
          !editing &&
          resizable &&
          handles.map((h) => {
            const p = handlePos(h, selBox);
            return (
              <rect
                key={h}
                data-handle={h}
                className="handle"
                x={p.x - 4.5}
                y={p.y - 4.5}
                width={9}
                height={9}
                rx={2}
                style={{ cursor: HANDLE_CURSOR[h] }}
              />
            );
          })}

        {/* drag from a dot to pull a connector out of the selected shape */}
        {single && !arrow && selBox && !editing && tool === 'select' && !busy &&
          SIDES.map((side) => {
            const p = portPos(side, selBox);
            return (
              <g key={side} data-port={side} className="port">
                <circle cx={p.x} cy={p.y} r={11} fill="transparent" />
                <circle cx={p.x} cy={p.y} r={4.5} className="port-dot" />
              </g>
            );
          })}

        {arrow && arrowGeo && !editing && tool === 'select' && (
          <>
            {arrowGeo.segs.map((seg, i) => {
              const m = screenPt({ x: (seg.a.x + seg.b.x) / 2, y: (seg.a.y + seg.b.y) / 2 });
              const tall = seg.axis === 'x';
              return (
                <rect
                  key={i}
                  data-seg={seg.axis}
                  className="seg-handle"
                  x={m.x - (tall ? 3.5 : 9)}
                  y={m.y - (tall ? 9 : 3.5)}
                  width={tall ? 7 : 18}
                  height={tall ? 18 : 7}
                  rx={3.5}
                  style={{ cursor: tall ? 'ew-resize' : 'ns-resize' }}
                />
              );
            })}
            {arrowGeo.route === 'straight' && (
              <circle
                data-bend="1"
                className="seg-handle"
                cx={screenPt(arrowGeo.label).x}
                cy={screenPt(arrowGeo.label).y}
                r={5}
                style={{ cursor: 'move' }}
              />
            )}
            {(['from', 'to'] as const).map((end) => {
              const p = screenPt(end === 'from' ? arrowGeo.start : arrowGeo.end);
              return (
                <circle
                  key={end}
                  data-end={end}
                  className={`end-handle ${arrow[end]?.id ? 'is-attached' : ''}`}
                  cx={p.x}
                  cy={p.y}
                  r={5.5}
                />
              );
            })}
          </>
        )}
      </svg>
      {editing && <TextEditor key={editing.id} shape={editing} view={view} theme={theme} />}
    </>
  );
}

function OutlineRect({ r, className }: { r: Rect; className: string }) {
  return <rect className={className} x={r.x} y={r.y} width={r.w} height={r.h} />;
}
