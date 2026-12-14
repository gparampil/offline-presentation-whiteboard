# Whiteboard

A local, offline whiteboard for drawing diagrams live while presenting.

## Starting it

Double-click **Whiteboard** on the desktop. It opens in its own window and runs entirely on this computer.

The shortcut runs `launcher/launch.ps1`, which starts a small local server (`launcher/serve.mjs`, port 4173) for the built app in `dist/` and opens it in an Edge or Chrome app window.

## After changing the code

```bash
npm run build
```

Then reopen the window. For live development with hot reload use `npm run dev` (port 5173). The two ports keep separate boards in the browser; a shared save folder (board menu → Save folder) bridges them.

## Shortcuts

| Key | Action |
| --- | --- |
| V / H | Select / pan |
| R / U / O / M | Rectangle / rounded rectangle / ellipse / diamond |
| A / L / T | Arrow / line / text |
| K | Laser pointer (hold the mouse button for a trail) |
| F | Presentation mode (hides the interface; F11 for fullscreen) |
| D | Dark / light |
| Scroll, + / − | Zoom |
| Space+drag, middle-drag | Pan |
| Ctrl+0 / Ctrl+1 | Fit everything / 100% |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+D, Alt+drag | Duplicate |
| Ctrl+G / Ctrl+Shift+G | Group / ungroup |
| Ctrl+Shift+C | Copy the board or selection as an image |
| Esc | Finish text, deselect, back to Select |

With one shape selected, typing goes into its label, so tool keys work when nothing is selected.

## Where boards live

- Always in the browser's storage for this app.
- Also as `<name>.whiteboard.json` files in a folder you choose from the board menu. Pick one: browser storage can be cleared.

## Code map

- `src/Canvas.tsx` – pointer interaction and the drawing surface
- `src/connect.ts` – connector attachment and routing
- `src/store.ts` – state, undo, boards, browser storage
- `src/files.ts` – save folder and file import
- `src/exporter.tsx` – PNG, SVG and clipboard export
- `src/Chrome.tsx`, `src/Boards.tsx` – toolbars and menus

## Licence

MIT. See [LICENSE](LICENSE). The Inter font is bundled through `@fontsource-variable/inter` under the SIL Open Font License.
