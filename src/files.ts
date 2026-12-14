import { useSyncExternalStore } from 'react';
import { addBoard, get, onSaved, readBoard, switchBoard, type BoardData } from './store';

/**
 * Optional second home for boards: a folder on disk the user picks once.
 * Every board is written there as "<name>.whiteboard.json" whenever it
 * changes, so clearing browser data cannot lose work.
 */

const EXT = '.whiteboard.json';
// The File System Access API is not in TypeScript's DOM typings yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dir = any;

export type FolderState = 'unsupported' | 'none' | 'locked' | 'connected';

interface Status {
  state: FolderState;
  name: string;
  error: string;
}

let status: Status = {
  state: 'showDirectoryPicker' in window ? 'none' : 'unsupported',
  name: '',
  error: '',
};
let dir: Dir = null;
/** File each board was last written to, so a rename can remove the old file. */
const written = new Map<string, string>();
const watchers = new Set<() => void>();

function update(patch: Partial<Status>) {
  status = { ...status, ...patch };
  watchers.forEach((w) => w());
}

export function useFolder(): Status {
  return useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => status,
  );
}

// ---- remembering the folder between sessions (IndexedDB can hold handles) ----

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('whiteboard', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('handles');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function remember(handle: Dir) {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction('handles', 'readwrite');
    tx.objectStore('handles').put(handle, 'folder');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function recall(): Promise<Dir> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = d.transaction('handles').objectStore('handles').get('folder');
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

// ---- reading and writing ----------------------------------------------------

const fileName = (name: string) => name.replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 80) + EXT;

async function writeOne(boardId: string) {
  if (!dir || status.state !== 'connected') return;
  const s = get();
  const meta = s.boards.find((b) => b.id === boardId);
  if (!meta) return;
  const data: BoardData = boardId === s.boardId ? { shapes: s.shapes, view: s.view } : readBoard(boardId);
  const name = fileName(meta.name);
  try {
    const handle = await dir.getFileHandle(name, { create: true });
    const stream = await handle.createWritable();
    await stream.write(JSON.stringify({ app: 'whiteboard', version: 1, id: meta.id, name: meta.name, ...data }));
    await stream.close();
    const previous = written.get(boardId);
    if (previous && previous !== name) await dir.removeEntry(previous).catch(() => {});
    written.set(boardId, name);
    if (status.error) update({ error: '' });
  } catch (err) {
    update({ error: `Could not save to the folder: ${(err as Error).message}` });
  }
}

interface BoardFile extends BoardData {
  id?: string;
  name?: string;
}

function parse(text: string): BoardFile | null {
  try {
    const data = JSON.parse(text);
    return Array.isArray(data?.shapes) ? data : null;
  } catch {
    return null;
  }
}

/** Bring in boards that exist in the folder but not in this browser, then write everything out. */
async function sync() {
  const known = new Set(get().boards.map((b) => b.id));
  const current = get().boardId;
  for await (const entry of dir.values()) {
    if (entry.kind !== 'file' || !entry.name.endsWith(EXT)) continue;
    const data = parse(await (await entry.getFile()).text());
    if (!data?.id) continue;
    if (known.has(data.id)) {
      written.set(data.id, entry.name);
      continue;
    }
    known.add(data.id);
    addBoard(data.name ?? entry.name.slice(0, -EXT.length), { shapes: data.shapes, view: data.view }, data.id);
    written.set(data.id, entry.name);
  }
  if (get().boardId !== current) switchBoard(current);
  for (const b of get().boards) await writeOne(b.id);
}

async function connect(handle: Dir) {
  dir = handle;
  update({ state: 'connected', name: handle.name, error: '' });
  try {
    await sync();
  } catch (err) {
    update({ error: `Could not read the folder: ${(err as Error).message}` });
  }
}

/** Ask the user for a folder. Must be called from a click. */
export async function chooseFolder() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite', id: 'whiteboard' });
    await remember(handle);
    await connect(handle);
  } catch (err) {
    if ((err as Error).name !== 'AbortError') update({ error: (err as Error).message });
  }
}

/** Browsers ask again for access after a restart. Must be called from a click. */
export async function unlockFolder() {
  if (!dir) return;
  try {
    if ((await dir.requestPermission({ mode: 'readwrite' })) === 'granted') await connect(dir);
  } catch (err) {
    update({ error: (err as Error).message });
  }
}

export async function removeBoardFile(boardId: string) {
  const name = written.get(boardId);
  written.delete(boardId);
  if (dir && name && status.state === 'connected') await dir.removeEntry(name).catch(() => {});
}

/** Open a board from a .whiteboard.json file picked by hand. */
export async function importFile(file: File): Promise<boolean> {
  const data = parse(await file.text());
  if (!data) return false;
  // Always a fresh id: importing twice gives two boards, never an overwrite.
  addBoard(data.name ?? file.name.replace(EXT, '').replace(/\.json$/, ''), { shapes: data.shapes, view: data.view });
  return true;
}

export async function initFolder() {
  if (status.state === 'unsupported') return;
  try {
    const handle = await recall();
    if (!handle) return;
    dir = handle;
    const permission = await handle.queryPermission({ mode: 'readwrite' });
    if (permission === 'granted') await connect(handle);
    else update({ state: 'locked', name: handle.name });
  } catch {
    /* no remembered folder */
  }
}

let timer = 0;
const dirty = new Set<string>();
onSaved((boardId) => {
  if (status.state !== 'connected') return;
  dirty.add(boardId);
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    // Also catch boards that were renamed or have never been written.
    for (const b of get().boards) if (written.get(b.id) !== fileName(b.name)) dirty.add(b.id);
    const ids = [...dirty];
    dirty.clear();
    for (const id of ids) await writeOne(id);
  }, 800);
});
