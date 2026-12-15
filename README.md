# Offline Presentation Whiteboard

[![CI](https://github.com/gparampil/offline-presentation-whiteboard/actions/workflows/ci.yml/badge.svg)](https://github.com/gparampil/offline-presentation-whiteboard/actions/workflows/ci.yml)

A free, offline whiteboard for drawing diagrams live while you present. Boxes, circles, diamonds, text and arrows that route themselves between shapes, all in a clean interface built for use on a projector or in a screen share.

It runs entirely on your own computer. There is no account, no subscription and no internet connection needed once it is set up.

**Download:** get the latest Windows or Mac package from the [download page](https://gparampil.github.io/offline-presentation-whiteboard/), unzip it and double-click the start file. You still need [Node.js](https://nodejs.org/) (LTS) installed.

## Screenshots

An order-flow diagram in dark mode (the default), with shapes, labelled arrows of different styles, and a free-text note:

![Order-flow diagram in dark mode](docs/dark.png)

The same board in light mode, for bright rooms and printed slides:

![Order-flow diagram in light mode](docs/light.png)

## What it does

- **Shapes:** rectangle, rounded rectangle, ellipse and diamond. Drag to draw, or click once for a default size. Resize handles, snapping guides, align and distribute, group, and layering.
- **Text:** select a shape and type to label it, or double-click empty canvas for free text. Labels wrap and centre themselves.
- **Connectors:** straight arrows, curved arrows and plain lines. Arrows attach to shapes and re-route themselves when you move either shape. Rounded elbows, flowing curves or straight, with a manual override for the route.
- **Colour:** a curated palette of 50 colours (10 hues by 5 shades) for fill, outline and text. Colours re-tune for dark and light mode, so a board drawn in one looks right in the other.
- **Navigation:** scroll to zoom toward the cursor, Space-drag or middle-drag to pan, Ctrl+0 to fit everything. An on-screen zoom control sits bottom-right.
- **Presenting:** a laser pointer that leaves a fading trail, and a presentation mode that hides the interface (F).
- **Boards:** several named boards, each saved automatically in the browser.
- **Export:** PNG, SVG, or copy the board or selection straight to the clipboard to paste into a slide. Background can be dark, light or transparent.
- **Save to a folder (optional):** choose a folder and every board is also saved as a `.whiteboard.json` file, so clearing browser data can't lose your work. Board files can be opened again on any machine.

## Requirements

- Windows 10 or 11 (PowerShell launcher) or macOS (`launcher/launch.command`).
- [Node.js](https://nodejs.org/) (LTS version) to build and serve the app.
- Microsoft Edge or Google Chrome (used to open the app in its own window; any browser works as a fallback). On a Mac, the first run of the downloaded start file may need right-click, then Open, because the file is unsigned.

## Setup

```bash
npm install
npm run build
```

Then start it with the launcher:

```powershell
powershell -ExecutionPolicy Bypass -File launcher\launch.ps1
```

This starts a small local server on port 4173 and opens the app in its own window. Create a desktop shortcut to `launcher\launch.ps1` if you want to start it with a double-click.

On a Mac, run `bash launcher/launch.command` instead.

For development with live reload, run `npm run dev` and open http://localhost:5173. Boards are stored per address, so boards made on one address don't appear on the other unless you use the same save folder in both.

## Development checks

```bash
npm run typecheck   # TypeScript, no emit
npm test            # unit tests (Vitest)
npm run build       # typecheck and production build
```

GitHub Actions runs the same three checks on every push and pull request to `main`.

## Shortcuts

| Key | Action |
| --- | --- |
| V / H | Select / pan |
| R / U / O / M | Rectangle / rounded rectangle / ellipse / diamond |
| A / C / L / T | Arrow / curved arrow / line / text |
| K | Laser pointer (hold the mouse button for a trail) |
| F | Presentation mode (hides the interface; F11 for fullscreen) |
| D | Dark / light |
| Scroll, + / − | Zoom |
| Space+drag, middle-drag | Pan |
| Ctrl+0 / Ctrl+1 | Fit everything / 100% |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+D, Alt+drag | Duplicate |
| Ctrl+G / Ctrl+Shift+G | Group / ungroup |
| Ctrl+S | Save now |
| Ctrl+Shift+C | Copy the board or selection as an image |
| Esc | Finish text, deselect, back to Select |

With one shape selected, typing goes straight into its label, so tool keys only act when nothing is selected.

## Code map

- `src/Canvas.tsx`: pointer interaction and the drawing surface
- `src/connect.ts`: connector attachment and routing
- `src/store.ts`: state, undo, boards and browser storage
- `src/files.ts`: save folder and file import
- `src/exporter.tsx`: PNG, SVG and clipboard export
- `src/Chrome.tsx`, `src/Boards.tsx`: toolbars and menus

## Licence

MIT. See [LICENSE](LICENSE). The Inter font is bundled through `@fontsource-variable/inter` under the SIL Open Font License.
