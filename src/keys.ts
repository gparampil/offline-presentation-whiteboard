import {
  copy,
  deleteSelection,
  duplicate,
  fitView,
  group,
  nudge,
  panBy,
  paste,
  reorder,
  selectAll,
  togglePresenting,
  toggleTheme,
  ungroup,
  zoomBy,
  zoomTo,
} from './actions';
import { copyImage } from './exporter';
import { get, redo, saveNow, set, undo } from './store';
import type { Tool } from './types';

export const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rect',
  u: 'round',
  o: 'ellipse',
  m: 'diamond',
  a: 'arrow',
  l: 'line',
  c: 'curve',
  k: 'laser',
  t: 'text',
};

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
};

export function installKeys() {
  const down = (e: KeyboardEvent) => {
    if (typing(e.target)) return;
    const s = get();
    const k = e.key.toLowerCase();

    if (e.key === ' ') {
      e.preventDefault();
      if (!s.space) set({ space: true });
      return;
    }

    if (e.ctrlKey || e.metaKey) {
      switch (k) {
        case 'z':
          if (e.shiftKey) redo();
          else undo();
          break;
        case 'y':
          redo();
          break;
        case 'a':
          selectAll();
          break;
        case 's':
          saveNow();
          break;
        case 'c':
          if (e.shiftKey) void copyImage(s.theme);
          else copy();
          break;
        case 'x':
          copy();
          deleteSelection();
          break;
        case 'v':
          paste();
          break;
        case 'd':
          duplicate();
          break;
        case 'g':
          if (e.shiftKey) ungroup();
          else group();
          break;
        case '0':
          fitView();
          break;
        case '1':
          zoomTo(1);
          break;
        case '=':
        case '+':
          zoomBy(1.25);
          break;
        case '-':
          zoomBy(0.8);
          break;
        case ']':
          reorder(e.shiftKey ? 'front' : 'forward');
          break;
        case '[':
          reorder(e.shiftKey ? 'back' : 'backward');
          break;
        default:
          return;
      }
      e.preventDefault();
      return;
    }
    if (e.altKey) return;

    if (e.key === 'Escape') {
      if (s.presenting && !s.selection.length && s.tool === 'select') togglePresenting();
      else set({ selection: [], tool: 'select' });
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelection();
      return;
    }
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (s.selection.length) {
        const step = e.shiftKey ? 10 : 1;
        nudge(dx * step, dy * step);
      } else {
        const step = e.shiftKey ? 240 : 60;
        panBy(-dx * step, -dy * step);
      }
      return;
    }
    if (e.key === '+' || e.key === '=') return zoomBy(1.25);
    if (e.key === '-' || e.key === '_') return zoomBy(0.8);

    // With exactly one shape selected, typing goes straight into its label.
    if (s.selection.length === 1) {
      if (e.key === 'Enter' || e.key === 'F2') {
        e.preventDefault();
        set({ editingId: s.selection[0], editSeed: '' });
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        set({ editingId: s.selection[0], editSeed: e.key });
        return;
      }
    }

    if (k === 'f') return togglePresenting();
    if (k === 'd') return toggleTheme();
    if (TOOL_KEYS[k]) set({ tool: TOOL_KEYS[k], selection: [] });
  };

  const up = (e: KeyboardEvent) => {
    if (e.key === ' ') set({ space: false });
  };
  const blur = () => get().space && set({ space: false });

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    };
}
