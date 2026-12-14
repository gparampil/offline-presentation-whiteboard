import { useEffect } from 'react';
import { BoardMenu } from './Boards';
import { Canvas } from './Canvas';
import { PropertiesBar, Toolbar, ZoomControls } from './Chrome';
import { initFolder } from './files';
import { installKeys } from './keys';
import { Laser } from './Laser';
import { get, set, useStore } from './store';
import { fitText } from './text';

export function App() {
  const theme = useStore((s) => s.theme);
  const presenting = useStore((s) => s.presenting);
  const empty = useStore((s) => s.shapes.length === 0);
  const laser = useStore((s) => s.tool === 'laser');

  useEffect(() => installKeys(), []);
  useEffect(() => void initFolder(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Text is measured with the real font, so lay it out again once it has loaded.
  useEffect(() => {
    void document.fonts?.ready.then(() => {
      const s = get();
      set({ shapes: s.shapes.map(fitText), fontEpoch: s.fontEpoch + 1 });
    });
  }, []);

  return (
    <div className={`app ${presenting ? 'is-presenting' : ''}`}>
      <Canvas />
      {laser && <Laser />}
      {!presenting && (
        <>
          <BoardMenu />
          <Toolbar />
          <PropertiesBar />
          <ZoomControls />
          {empty && (
            <div className="empty-hint">
              <strong>Pick a shape and drag, or double-click to type.</strong>
              <span>
                Scroll to zoom · hold <kbd>Space</kbd> and drag to pan · <kbd>F</kbd> to present
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
