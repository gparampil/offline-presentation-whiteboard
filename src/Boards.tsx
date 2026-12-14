import { useEffect, useRef, useState } from 'react';
import { copyImage, exportPng, exportSvg, type Background } from './exporter';
import { chooseFolder, importFile, removeBoardFile, unlockFolder, useFolder } from './files';
import { Icons } from './icons';
import { addBoard, deleteBoard, renameBoard, switchBoard, useStore } from './store';

const BACKGROUNDS: { value: Background; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'clear', label: 'Clear' },
];

/** Board switcher, export and save-folder controls. */
export function BoardMenu() {
  const boards = useStore((s) => s.boards);
  const boardId = useStore((s) => s.boardId);
  const theme = useStore((s) => s.theme);
  const hasSelection = useStore((s) => s.selection.length > 0);
  const folder = useFolder();
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [background, setBackground] = useState<Background>(theme);
  const [note, setNote] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = boards.find((b) => b.id === boardId);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setRenaming(null);
      setNote('');
    }
  }, [open]);

  const say = async (result: string | Promise<string>) => setNote(await result);

  const remove = (id: string, name: string) => {
    const where = folder.state === 'connected' ? ' Its file in the save folder is deleted too.' : '';
    if (!window.confirm(`Delete "${name}"? This cannot be undone.${where}`)) return;
    void removeBoardFile(id);
    deleteBoard(id);
  };

  return (
    <div className="board-menu" ref={ref}>
      <button
        type="button"
        className="panel board-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="board-name">{current?.name ?? 'Board'}</span>
        {Icons.chevron}
      </button>

      {open && (
        <div className="panel menu">
          <div className="menu-label">Boards</div>
          {boards.map((b) =>
            renaming === b.id ? (
              <input
                key={b.id}
                className="menu-input"
                defaultValue={b.name}
                autoFocus
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') setRenaming(null);
                }}
                onBlur={(e) => {
                  if (renaming === b.id) renameBoard(b.id, e.target.value);
                  setRenaming(null);
                }}
              />
            ) : (
              <div key={b.id} className={`menu-row ${b.id === boardId ? 'is-current' : ''}`}>
                <button type="button" className="menu-item" onClick={() => switchBoard(b.id)}>
                  <span className="menu-check">{b.id === boardId && Icons.check}</span>
                  <span className="menu-text">{b.name}</span>
                </button>
                <button
                  type="button"
                  className="menu-icon"
                  title="Rename"
                  aria-label={`Rename ${b.name}`}
                  onClick={() => setRenaming(b.id)}
                >
                  {Icons.pencil}
                </button>
                {boards.length > 1 && (
                  <button
                    type="button"
                    className="menu-icon"
                    title="Delete"
                    aria-label={`Delete ${b.name}`}
                    onClick={() => remove(b.id, b.name)}
                  >
                    {Icons.trash}
                  </button>
                )}
              </div>
            ),
          )}
          <button type="button" className="menu-item" onClick={() => setRenaming(addBoard())}>
            <span className="menu-check">{Icons.plus}</span>
            <span className="menu-text">New board</span>
          </button>

          <div className="menu-divider" />
          <div className="menu-label">Export {hasSelection ? 'selection' : 'board'}</div>
          <div className="segmented" role="radiogroup" aria-label="Background">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.value}
                type="button"
                role="radio"
                aria-checked={background === b.value}
                className={background === b.value ? 'is-active' : ''}
                onClick={() => setBackground(b.value)}
              >
                {b.label}
              </button>
            ))}
          </div>
          <div className="menu-actions">
            <button type="button" className="menu-button" onClick={() => say(exportPng(background))}>
              PNG
            </button>
            <button type="button" className="menu-button" onClick={() => say(exportSvg(background))}>
              SVG
            </button>
            <button type="button" className="menu-button" onClick={() => say(copyImage(background))}>
              Copy image
            </button>
          </div>

          <div className="menu-divider" />
          <div className="menu-label">Save folder</div>
          {folder.state === 'unsupported' && (
            <div className="menu-note">This browser cannot save to a folder. Boards are kept in the browser only.</div>
          )}
          {folder.state === 'none' && (
            <>
              <div className="menu-note">Boards are kept in this browser only. Pick a folder to also save them as files.</div>
              <button type="button" className="menu-button wide" onClick={() => void chooseFolder()}>
                Choose folder…
              </button>
            </>
          )}
          {folder.state === 'locked' && (
            <>
              <div className="menu-note warn">Not saving to “{folder.name}” until you allow access again.</div>
              <button type="button" className="menu-button wide" onClick={() => void unlockFolder()}>
                Allow access
              </button>
            </>
          )}
          {folder.state === 'connected' && (
            <>
              <div className="menu-note ok">Saving every change to “{folder.name}”.</div>
              <button type="button" className="menu-button wide" onClick={() => void chooseFolder()}>
                Change folder…
              </button>
            </>
          )}
          {folder.error && <div className="menu-note warn">{folder.error}</div>}
          <button type="button" className="menu-button wide" onClick={() => fileRef.current?.click()}>
            Open a board file…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) setNote((await importFile(file)) ? 'Board opened' : 'That file is not a whiteboard');
            }}
          />
          {note && <div className="menu-note status">{note}</div>}
        </div>
      )}
    </div>
  );
}
