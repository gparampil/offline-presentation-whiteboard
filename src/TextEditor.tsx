import { useEffect, useRef } from 'react';
import { geoOf } from './connect';
import { resolve } from './palette';
import { get, record, set } from './store';
import { FONT, LINE_HEIGHT, fitText, textLimit, weightOf } from './text';
import type { Shape, Theme, View } from './types';

interface Props {
  shape: Shape;
  view: View;
  theme: Theme;
}

/** In-place text editing, laid over the shape so the text does not jump. */
export function TextEditor({ shape: s, view, theme }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const free = s.kind === 'text';
  // Read once per mount: the effect below can run twice in development.
  const seed = useRef(get().editSeed).current;

  useEffect(() => {
    const el = ref.current!;
    el.textContent = s.text + seed;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    if (seed || !s.text) range.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    // Mount-only: the editor owns its text until it commits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = (deselect: boolean) => {
    if (done.current) return;
    done.current = true;
    const text = (ref.current?.innerText ?? '').replace(/\r/g, '').replace(/\s+$/, '');
    const state = get();
    const without = state.shapes.filter((x) => x.id !== s.id);
    const brandNew = free && !s.text;
    const selection = deselect ? [] : state.selection;

    if (free && !text) {
      // Empty free text is not worth keeping.
      if (!brandNew) record();
      set({ shapes: without, editingId: null, selection: selection.filter((id) => id !== s.id) });
      return;
    }
    if (text !== s.text) {
      record(brandNew ? without : state.shapes);
      set({
        shapes: state.shapes.map((x) => (x.id === s.id ? fitText({ ...x, text }) : x)),
        editingId: null,
        selection,
      });
      return;
    }
    set({ editingId: null, selection });
  };

  const limit = textLimit(s);
  // An arrow's label is centred on the middle of its path.
  const label = s.kind === 'arrow' ? geoOf(s.id)?.label : undefined;
  const box = label ? { x: label.x, y: label.y, w: 0, h: 0 } : s;

  return (
    <div
      className={`text-editor ${label ? 'is-label' : ''}`}
      style={{
        left: box.x * view.zoom + view.x,
        top: box.y * view.zoom + view.y,
        width: free ? undefined : box.w,
        height: free ? undefined : box.h,
        transform: `scale(${view.zoom})`,
        justifyContent: free ? 'flex-start' : 'center',
        alignItems: free ? 'flex-start' : 'center',
      }}
    >
      <div
        ref={ref}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        spellCheck={false}
        onBlur={() => commit(false)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            commit(true);
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commit(false);
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          font: `${weightOf(s)} ${s.fontSize}px/${LINE_HEIGHT} ${FONT}`,
          color: resolve(s.textColor, theme),
          textAlign: free ? 'left' : 'center',
          whiteSpace: free && s.auto ? 'pre' : 'pre-wrap',
          overflowWrap: 'anywhere',
          width: free && !s.auto ? s.w : undefined,
          maxWidth: isFinite(limit) ? limit : undefined,
          minWidth: 2,
        }}
      />
    </div>
  );
}
