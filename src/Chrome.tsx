import { useEffect, useRef, useState } from 'react';
import { geoOf } from './connect';
import {
  align,
  applyArrow,
  applyStyle,
  deleteSelection,
  distribute,
  fitView,
  reorder,
  togglePresenting,
  toggleTheme,
  zoomBy,
  zoomTo,
} from './actions';
import { Icons } from './icons';
import { HUES, SHADES, colorRef, resolve } from './palette';
import { redo, set, undo, useStore } from './store';
import { FONT_SIZES } from './text';
import type { StyleProps, Theme, Tool } from './types';

const TOOLS: { tool: Tool; label: string; key: string; icon: JSX.Element }[] = [
  { tool: 'select', label: 'Select', key: 'V', icon: Icons.select },
  { tool: 'hand', label: 'Pan', key: 'H', icon: Icons.hand },
  { tool: 'rect', label: 'Rectangle', key: 'R', icon: Icons.rect },
  { tool: 'round', label: 'Rounded rectangle', key: 'U', icon: Icons.round },
  { tool: 'ellipse', label: 'Ellipse', key: 'O', icon: Icons.ellipse },
  { tool: 'diamond', label: 'Diamond', key: 'M', icon: Icons.diamond },
  { tool: 'arrow', label: 'Arrow', key: 'A', icon: Icons.arrow },
  { tool: 'curve', label: 'Curved arrow', key: 'C', icon: Icons.curveArrow },
  { tool: 'line', label: 'Line', key: 'L', icon: Icons.line },
  { tool: 'text', label: 'Text', key: 'T', icon: Icons.text },
  { tool: 'laser', label: 'Laser pointer', key: 'K', icon: Icons.laser },
];

interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tip: string;
  hint?: string;
  active?: boolean;
  side?: 'right' | 'bottom' | 'top';
}

function Btn({ tip, hint, active, side = 'bottom', className = '', children, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      aria-label={tip}
      aria-pressed={active}
      className={`btn ${active ? 'is-active' : ''} ${className}`}
      onPointerDown={(e) => e.preventDefault()}
      {...rest}
    >
      {children}
      <span className={`tip tip-${side}`}>
        {tip}
        {hint && <kbd>{hint}</kbd>}
      </span>
    </button>
  );
}

export function Toolbar() {
  const tool = useStore((s) => s.tool);
  const theme = useStore((s) => s.theme);
  return (
    <div className="panel toolbar">
      {TOOLS.map((t, i) => (
        <div key={t.tool} className="toolbar-item">
          {(i === 2 || i === 6 || i === 10) && <div className="divider-h" />}
          <Btn
            tip={t.label}
            hint={t.key}
            side="right"
            active={tool === t.tool}
            onClick={() => set({ tool: t.tool })}
          >
            {t.icon}
          </Btn>
        </div>
      ))}
      <div className="divider-h" />
      <Btn tip="Undo" hint="Ctrl Z" side="right" onClick={undo}>
        {Icons.undo}
      </Btn>
      <Btn tip="Redo" hint="Ctrl Y" side="right" onClick={redo}>
        {Icons.redo}
      </Btn>
      <div className="divider-h" />
      <Btn
        tip={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        hint="D"
        side="right"
        onClick={toggleTheme}
      >
        {theme === 'dark' ? Icons.sun : Icons.moon}
      </Btn>
      <Btn tip="Present" hint="F" side="right" onClick={togglePresenting}>
        {Icons.present}
      </Btn>
    </div>
  );
}

export function ZoomControls() {
  const zoom = useStore((s) => s.view.zoom);
  return (
    <div className="panel zoom">
      <Btn tip="Zoom out" hint="−" side="top" onClick={() => zoomBy(0.8)}>
        <span className="glyph">−</span>
      </Btn>
      <Btn tip="Reset to 100%" hint="Ctrl 1" side="top" className="zoom-value" onClick={() => zoomTo(1)}>
        {Math.round(zoom * 100)}%
      </Btn>
      <Btn tip="Zoom in" hint="+" side="top" onClick={() => zoomBy(1.25)}>
        <span className="glyph">+</span>
      </Btn>
      <div className="divider-v" />
      <Btn tip="Fit everything" hint="Ctrl 0" side="top" className="zoom-fit" onClick={fitView}>
        Fit
      </Btn>
    </div>
  );
}

// ---- colour picker -------------------------------------------------------

type ColourProp = 'fill' | 'stroke' | 'textColor';

function Swatch({ value, theme, kind }: { value: string; theme: Theme; kind: ColourProp }) {
  if (value === 'none') return <span className="swatch swatch-none">{Icons.none}</span>;
  const c = resolve(value, theme);
  if (kind === 'stroke') return <span className="swatch swatch-ring" style={{ borderColor: c }} />;
  if (kind === 'textColor')
    return (
      <span className="swatch swatch-text" style={{ color: c }}>
        A
      </span>
    );
  return <span className="swatch" style={{ background: c }} />;
}

function Palette({
  value,
  theme,
  allowNone,
  onPick,
}: {
  value: string;
  theme: Theme;
  allowNone: boolean;
  onPick: (ref: string) => void;
}) {
  const recent = useStore((s) => s.recent);
  const chip = (ref: string, title: string) => (
    <button
      key={ref}
      type="button"
      title={title}
      aria-label={title}
      className={`chip ${value === ref ? 'is-current' : ''}`}
      style={{ background: resolve(ref, theme) }}
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => onPick(ref)}
    />
  );
  return (
    <div className="panel palette" onPointerDown={(e) => e.stopPropagation()}>
      <div className="palette-row">
        <button
          type="button"
          className={`palette-option ${value === 'ink' ? 'is-current' : ''}`}
          onClick={() => onPick('ink')}
        >
          <span className="chip chip-static" style={{ background: resolve('ink', theme) }} />
          Auto
        </button>
        {allowNone && (
          <button
            type="button"
            className={`palette-option ${value === 'none' ? 'is-current' : ''}`}
            onClick={() => onPick('none')}
          >
            <span className="chip chip-static chip-none" />
            None
          </button>
        )}
      </div>
      <div className="palette-grid">
        {SHADES.map((shade) =>
          HUES.map((hue) => chip(colorRef(hue.name, shade), `${hue.label} ${shade + 1}`)),
        )}
      </div>
      {recent.length > 0 && (
        <>
          <div className="palette-label">Recent</div>
          <div className="palette-grid">{recent.map((ref) => chip(ref, 'Recent colour'))}</div>
        </>
      )}
    </div>
  );
}

export function PropertiesBar() {
  const shapes = useStore((s) => s.shapes);
  const selection = useStore((s) => s.selection);
  const theme = useStore((s) => s.theme);
  const editingId = useStore((s) => s.editingId);
  const [open, setOpen] = useState<ColourProp | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);

  const picked = shapes.filter((s) => selection.includes(s.id));
  useEffect(() => {
    if (!picked.length) setOpen(null);
  }, [picked.length]);
  if (!picked.length || editingId) return null;

  const first = picked[0];
  const arrows = picked.filter((s) => s.kind === 'arrow');
  const arrow = arrows[0];
  const hasFill = picked.some((s) => s.kind !== 'text' && s.kind !== 'arrow');
  const hasBox = hasFill || arrows.length > 0;
  const lined = picked.find((s) => s.kind !== 'text') ?? first;
  const route = arrow ? (geoOf(arrow.id)?.route ?? 'elbow') : 'elbow';
  const style = (patch: Partial<StyleProps>) => applyStyle(patch);

  const colour = (prop: ColourProp, label: string) => (
    <div className="pop-anchor">
      <Btn tip={label} active={open === prop} onClick={() => setOpen(open === prop ? null : prop)}>
        <Swatch value={(prop === 'textColor' ? first : lined)[prop]} theme={theme} kind={prop} />
      </Btn>
      {open === prop && (
        <Palette
          value={first[prop]}
          theme={theme}
          allowNone={prop !== 'textColor'}
          onPick={(c) => style({ [prop]: c })}
        />
      )}
    </div>
  );

  return (
    <div className="panel properties" ref={ref}>
      {hasFill && colour('fill', 'Fill')}
      {hasBox && colour('stroke', hasFill ? 'Outline' : 'Line colour')}
      {colour('textColor', 'Text colour')}
      {hasBox && (
        <>
          <div className="divider-v" />
          {[1, 2, 4].map((w) => (
            <Btn
              key={w}
              tip={w === 1 ? 'Thin line' : w === 2 ? 'Medium line' : 'Thick line'}
              active={lined.strokeWidth === w}
              onClick={() => style({ strokeWidth: w })}
            >
              <span className="weight" style={{ height: w === 4 ? 4 : w === 2 ? 2.25 : 1.25 }} />
            </Btn>
          ))}
          <Btn tip="Dashed" active={lined.dashed} onClick={() => style({ dashed: !lined.dashed })}>
            {Icons.dashed}
          </Btn>
        </>
      )}
      {arrow && (
        <>
          <div className="divider-v" />
          <Btn
            tip="Rounded elbow"
            active={route === 'elbow'}
            onClick={() => applyArrow({ route: 'elbow', bend: undefined })}
          >
            {Icons.routeElbow}
          </Btn>
          <Btn
            tip="Flowing curve"
            active={route === 'curve'}
            onClick={() => applyArrow({ route: 'curve', via: undefined, bend: undefined })}
          >
            {Icons.routeCurve}
          </Btn>
          <Btn
            tip="Straight"
            active={route === 'straight'}
            onClick={() => applyArrow({ route: 'straight', via: undefined })}
          >
            {Icons.routeStraight}
          </Btn>
          {(arrow.via || arrow.bend) && (
            <Btn tip="Reset route" onClick={() => applyArrow({ via: undefined, bend: undefined })}>
              {Icons.reset}
            </Btn>
          )}
          <div className="divider-v" />
          <Btn tip="No arrowheads" active={arrow.heads === 'none'} onClick={() => applyArrow({ heads: 'none' })}>
            {Icons.headNone}
          </Btn>
          <Btn
            tip="Arrowhead at end"
            active={(arrow.heads ?? 'end') === 'end'}
            onClick={() => applyArrow({ heads: 'end' })}
          >
            {Icons.headEnd}
          </Btn>
          <Btn tip="Arrowheads at both ends" active={arrow.heads === 'both'} onClick={() => applyArrow({ heads: 'both' })}>
            {Icons.headBoth}
          </Btn>
        </>
      )}
      <div className="divider-v" />
      {FONT_SIZES.map((f) => (
        <Btn
          key={f.size}
          tip={`Text size ${f.label}`}
          className="btn-text"
          active={first.fontSize === f.size}
          onClick={() => style({ fontSize: f.size })}
        >
          {f.label}
        </Btn>
      ))}
      <Btn tip="Bold" className="btn-text btn-bold" active={first.bold} onClick={() => style({ bold: !first.bold })}>
        B
      </Btn>
      <div className="divider-v" />
      <Btn tip="Bring to front" hint="Ctrl Shift ]" onClick={() => reorder('front')}>
        {Icons.front}
      </Btn>
      <Btn tip="Send to back" hint="Ctrl Shift [" onClick={() => reorder('back')}>
        {Icons.back}
      </Btn>
      {picked.length > 1 && (
        <>
          <div className="divider-v" />
          <Btn tip="Align left" onClick={() => align('left')}>
            {Icons.alignLeft}
          </Btn>
          <Btn tip="Align centre" onClick={() => align('center')}>
            {Icons.alignCenter}
          </Btn>
          <Btn tip="Align right" onClick={() => align('right')}>
            {Icons.alignRight}
          </Btn>
          <Btn tip="Align top" onClick={() => align('top')}>
            {Icons.alignTop}
          </Btn>
          <Btn tip="Align middle" onClick={() => align('middle')}>
            {Icons.alignMiddle}
          </Btn>
          <Btn tip="Align bottom" onClick={() => align('bottom')}>
            {Icons.alignBottom}
          </Btn>
          {picked.length > 2 && (
            <>
              <Btn tip="Space evenly across" onClick={() => distribute('x')}>
                {Icons.distributeH}
              </Btn>
              <Btn tip="Space evenly down" onClick={() => distribute('y')}>
                {Icons.distributeV}
              </Btn>
            </>
          )}
        </>
      )}
      <div className="divider-v" />
      <Btn tip="Delete" hint="Del" onClick={deleteSelection}>
        {Icons.trash}
      </Btn>
    </div>
  );
}
