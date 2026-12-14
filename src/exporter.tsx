import { renderToStaticMarkup } from 'react-dom/server';
import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import { bbox } from './actions';
import { CANVAS } from './palette';
import { ShapeView } from './ShapeView';
import { get } from './store';
import type { Theme } from './types';

/** 'clear' keeps the current theme's colours on a transparent background. */
export type Background = 'dark' | 'light' | 'clear';

const PAD = 32;

function boardName() {
  const s = get();
  return (s.boards.find((b) => b.id === s.boardId)?.name ?? 'whiteboard').replace(/[\\/:*?"<>|]/g, '-');
}

/** The selection if there is one, otherwise the whole board, as a standalone SVG. */
function buildSvg(background: Background, fontCss = '') {
  const s = get();
  const theme: Theme = background === 'clear' ? s.theme : background;
  const shapes = s.selection.length ? s.shapes.filter((sh) => s.selection.includes(sh.id)) : s.shapes;
  if (!shapes.length) return null;
  const b = bbox(shapes);
  const x = Math.floor(b.x - PAD);
  const y = Math.floor(b.y - PAD);
  const w = Math.ceil(b.w + PAD * 2);
  const h = Math.ceil(b.h + PAD * 2);
  const svg = renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`}>
      {fontCss && <style dangerouslySetInnerHTML={{ __html: fontCss }} />}
      {background !== 'clear' && <rect x={x} y={y} width={w} height={h} fill={CANVAS[theme]} />}
      {shapes.map((sh) => (
        <ShapeView key={sh.id} shape={sh} theme={theme} />
      ))}
    </svg>,
  );
  return { svg, w, h };
}

let fontCss: Promise<string> | null = null;

/** An image drawn from SVG cannot see the page's fonts, so the font travels inside it. */
function embeddedFont(): Promise<string> {
  fontCss ??= fetch(interUrl)
    .then((r) => r.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(${reader.result}) format("woff2");}`,
            );
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => '');
  return fontCss;
}

async function buildPng(background: Background, scale = 2): Promise<Blob | null> {
  const built = buildSvg(background, await embeddedFont());
  if (!built) return null;
  const url = URL.createObjectURL(new Blob([built.svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = built.w * scale;
    canvas.height = built.h * scale;
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Each returns a short message for the user. */
export async function exportPng(background: Background): Promise<string> {
  const blob = await buildPng(background);
  if (!blob) return 'Nothing to export yet';
  download(blob, `${boardName()}.png`);
  return 'PNG saved to Downloads';
}

export function exportSvg(background: Background): string {
  const built = buildSvg(background);
  if (!built) return 'Nothing to export yet';
  download(new Blob([built.svg], { type: 'image/svg+xml' }), `${boardName()}.svg`);
  return 'SVG saved to Downloads';
}

export async function copyImage(background: Background): Promise<string> {
  try {
    // The clipboard wants the promise handed over inside the click, before the image is ready.
    const png = buildPng(background).then((blob) => {
      if (!blob) throw new Error('empty');
      return blob;
    });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return 'Copied. Paste it into your slide';
  } catch (err) {
    return (err as Error).message === 'empty' ? 'Nothing to copy yet' : 'Could not reach the clipboard';
  }
}
