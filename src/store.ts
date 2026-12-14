import { useSyncExternalStore } from 'react';
import { syncArrows } from './connect';
import type { Shape, StyleProps, Theme, Tool, View } from './types';

export interface BoardMeta {
  id: string;
  name: string;
}

export interface BoardData {
  shapes: Shape[];
  view: View;
}

export interface State {
  boards: BoardMeta[];
  boardId: string;
  shapes: Shape[];
  selection: string[];
  tool: Tool;
  view: View;
  theme: Theme;
  editingId: string | null;
  /** Character that started an edit by typing on a selected shape */
  editSeed: string;
  recent: string[];
  style: StyleProps;
  space: boolean;
  presenting: boolean;
  /** Bumped when fonts finish loading so text is measured again */
  fontEpoch: number;
}

const INDEX_KEY = 'whiteboard.v2';
const LEGACY_KEY = 'whiteboard.v1';
const boardKey = (id: string) => `whiteboard.board.${id}`;

export const newId = () => Math.random().toString(36).slice(2, 10);

const HOME: View = { x: 0, y: 0, zoom: 1 };

const defaults: State = {
  boards: [],
  boardId: '',
  shapes: [],
  selection: [],
  tool: 'select',
  view: HOME,
  theme: 'dark',
  editingId: null,
  editSeed: '',
  recent: [],
  style: {
    stroke: 'ink',
    fill: 'none',
    textColor: 'ink',
    strokeWidth: 2,
    dashed: false,
    fontSize: 18,
    bold: false,
  },
  space: false,
  presenting: false,
  fontEpoch: 0,
};

/** Keep a copy of anything we could not read, so the next autosave cannot destroy it. */
function backup(key: string) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) localStorage.setItem(`${key}.backup`, raw);
  } catch {
    /* nothing more we can do */
  }
}

export function readBoard(id: string): BoardData {
  try {
    const raw = localStorage.getItem(boardKey(id));
    if (raw) {
      const saved = JSON.parse(raw);
      return { shapes: Array.isArray(saved.shapes) ? saved.shapes : [], view: saved.view ?? HOME };
    }
  } catch {
    backup(boardKey(id));
  }
  return { shapes: [], view: HOME };
}

export function writeBoard(id: string, data: BoardData) {
  try {
    localStorage.setItem(boardKey(id), JSON.stringify(data));
  } catch {
    /* storage unavailable: the board still works for this session */
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const boards: BoardMeta[] = Array.isArray(saved.boards) ? saved.boards : [];
      if (boards.length) {
        const boardId = boards.some((b) => b.id === saved.boardId) ? saved.boardId : boards[0].id;
        const data = readBoard(boardId);
        return {
          ...defaults,
          boards,
          boardId,
          shapes: syncArrows(data.shapes),
          view: data.view,
          theme: saved.theme === 'light' ? 'light' : 'dark',
          recent: Array.isArray(saved.recent) ? saved.recent : [],
          style: { ...defaults.style, ...(saved.style ?? {}) },
        };
      }
    }
  } catch {
    backup(INDEX_KEY);
  }

  // First run, or a board from before there were several: start with one board.
  const first: BoardMeta = { id: newId(), name: 'Board 1' };
  let legacy: Partial<State> = {};
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw) legacy = JSON.parse(raw);
  } catch {
    backup(LEGACY_KEY);
  }
  return {
    ...defaults,
    boards: [first],
    boardId: first.id,
    shapes: syncArrows(Array.isArray(legacy.shapes) ? legacy.shapes : []),
    view: legacy.view ?? HOME,
    theme: legacy.theme === 'light' ? 'light' : 'dark',
    recent: Array.isArray(legacy.recent) ? legacy.recent : [],
    style: { ...defaults.style, ...(legacy.style ?? {}) },
  };
}

let state: State = load();
const listeners = new Set<() => void>();
const saveListeners = new Set<(boardId: string) => void>();
let saveTimer = 0;

/** Called after each save with the id of the board that was written. */
export function onSaved(fn: (boardId: string) => void) {
  saveListeners.add(fn);
}

export function saveNow() {
  clearTimeout(saveTimer);
  try {
    const { boards, boardId, theme, recent, style, shapes, view } = state;
    localStorage.setItem(INDEX_KEY, JSON.stringify({ boards, boardId, theme, recent, style }));
    writeBoard(boardId, { shapes, view });
  } catch {
    /* storage unavailable: the board still works for this session */
  }
  saveListeners.forEach((fn) => fn(state.boardId));
}

export const get = () => state;

export function set(patch: Partial<State>) {
  // Arrows follow the shapes they are attached to, whatever changed them.
  if (patch.shapes && patch.shapes !== state.shapes) {
    patch = { ...patch, shapes: syncArrows(patch.shapes) };
  }
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 300);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

window.addEventListener('beforeunload', saveNow);

// ---- history (one pair of stacks per board) --------------------------------

interface Stacks {
  undo: Shape[][];
  redo: Shape[][];
}
const history = new Map<string, Stacks>();

function stacks(): Stacks {
  let s = history.get(state.boardId);
  if (!s) history.set(state.boardId, (s = { undo: [], redo: [] }));
  return s;
}

/** Remember a shapes snapshot as the state to return to on undo. */
export function record(before: Shape[] = state.shapes) {
  const s = stacks();
  s.undo.push(before);
  if (s.undo.length > 300) s.undo.shift();
  s.redo.length = 0;
}

/** Recorded change to the shapes list. */
export function change(fn: (shapes: Shape[]) => Shape[], extra: Partial<State> = {}) {
  record();
  set({ shapes: fn(state.shapes), ...extra });
}

function restore(from: Shape[][], to: Shape[][]) {
  const next = from.pop();
  if (!next) return;
  to.push(state.shapes);
  set({
    shapes: next,
    selection: state.selection.filter((id) => next.some((s) => s.id === id)),
    editingId: null,
  });
}

export const undo = () => restore(stacks().undo, stacks().redo);
export const redo = () => restore(stacks().redo, stacks().undo);

// ---- boards ----------------------------------------------------------------

const cleared = { selection: [], editingId: null, tool: 'select' as Tool };

export function switchBoard(id: string) {
  if (id === state.boardId || !state.boards.some((b) => b.id === id)) return;
  saveNow();
  const data = readBoard(id);
  set({ boardId: id, shapes: data.shapes, view: data.view, ...cleared });
  saveNow();
}

function uniqueName(base: string): string {
  const names = new Set(state.boards.map((b) => b.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
  }
}

/** Add a board (optionally with content) and switch to it. */
export function addBoard(name?: string, data?: BoardData, id = newId()): string {
  saveNow();
  const meta: BoardMeta = { id, name: uniqueName(name?.trim() || `Board ${state.boards.length + 1}`) };
  const content = data ?? { shapes: [], view: HOME };
  writeBoard(id, content);
  set({ boards: [...state.boards, meta], boardId: id, shapes: content.shapes, view: content.view, ...cleared });
  saveNow();
  return id;
}

export function renameBoard(id: string, name: string) {
  const clean = name.trim();
  if (!clean) return;
  set({ boards: state.boards.map((b) => (b.id === id ? { ...b, name: clean } : b)) });
  saveNow();
}

export function deleteBoard(id: string) {
  if (state.boards.length < 2) return;
  const boards = state.boards.filter((b) => b.id !== id);
  if (id === state.boardId) {
    const data = readBoard(boards[0].id);
    set({ boards, boardId: boards[0].id, shapes: data.shapes, view: data.view, ...cleared });
  } else {
    set({ boards });
  }
  try {
    localStorage.removeItem(boardKey(id));
  } catch {
    /* ignore */
  }
  history.delete(id);
  saveNow();
}
