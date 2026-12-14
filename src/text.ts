import type { Shape } from './types';

export const FONT = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
export const LINE_HEIGHT = 1.3;
export const FONT_SIZES = [
  { label: 'S', size: 14 },
  { label: 'M', size: 18 },
  { label: 'L', size: 26 },
  { label: 'XL', size: 40 },
];

const ctx = document.createElement('canvas').getContext('2d')!;

export const weightOf = (s: Pick<Shape, 'bold'>) => (s.bold ? 650 : 450);
export const fontOf = (s: Pick<Shape, 'bold' | 'fontSize'>) =>
  `${weightOf(s)} ${s.fontSize}px ${FONT}`;

function width(text: string, font: string): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

/** Greedy word wrap that also breaks words longer than the line. */
export const measure = width;

export function wrap(text: string, font: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (!isFinite(maxW)) {
      out.push(para);
      continue;
    }
    let line = '';
    for (const word of para.split(' ')) {
      const candidate = line ? line + ' ' + word : word;
      if (width(candidate, font) <= maxW) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      line = word;
      while (line.length > 1 && width(line, font) > maxW) {
        let n = line.length - 1;
        while (n > 1 && width(line.slice(0, n), font) > maxW) n--;
        out.push(line.slice(0, n));
        line = line.slice(n);
      }
    }
    out.push(line);
  }
  return out;
}

/** Width available to text inside a shape. */
export function textLimit(s: Shape): number {
  switch (s.kind) {
    case 'text':
      return s.auto ? Infinity : Math.max(20, s.w);
    case 'arrow':
      return 200;
    case 'ellipse':
      return Math.max(20, s.w * 0.74);
    case 'diamond':
      return Math.max(20, s.w * 0.56);
    default:
      return Math.max(20, s.w - 24);
  }
}

export function layout(s: Shape): string[] {
  if (!s.text) return [];
  return wrap(s.text, fontOf(s), textLimit(s));
}

/** Free text sizes itself to its content; other shapes are returned as is. */
export function fitText(s: Shape): Shape {
  if (s.kind !== 'text') return s;
  const font = fontOf(s);
  const lines = wrap(s.text || ' ', font, textLimit(s));
  const h = lines.length * s.fontSize * LINE_HEIGHT;
  const w = s.auto ? Math.max(8, Math.ceil(Math.max(...lines.map((l) => width(l, font))))) : s.w;
  return { ...s, w, h };
}
