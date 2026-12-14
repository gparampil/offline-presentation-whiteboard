import { memo } from 'react';
import { geoOf, headPoints } from './connect';
import { CANVAS, resolve } from './palette';
import { FONT, LINE_HEIGHT, fontOf, layout, measure, weightOf } from './text';
import type { Shape, Theme } from './types';

interface Props {
  shape: Shape;
  theme: Theme;
  hideText?: boolean;
  /** Only used to re-measure text once fonts have loaded */
  fontEpoch?: number;
}

function outline(s: Shape, common: React.SVGAttributes<SVGElement>) {
  const { x, y, w, h } = s;
  switch (s.kind) {
    case 'ellipse':
      return <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...common} />;
    case 'diamond':
      return (
        <polygon
          points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
          {...common}
        />
      );
    case 'text':
      return <rect x={x} y={y} width={w} height={h} fill="none" stroke="none" pointerEvents="all" />;
    default: {
      const r = s.kind === 'round' ? Math.min(14, w / 2, h / 2) : 0;
      return <rect x={x} y={y} width={w} height={h} rx={r} {...common} />;
    }
  }
}

function Arrow({ shape: s, theme, hideText }: Props) {
  const geo = geoOf(s.id);
  if (!geo) return null;
  const colour = resolve(s.stroke === 'none' ? 'ink' : s.stroke, theme);
  const heads = s.heads ?? 'end';
  const lines = hideText ? [] : layout(s);
  const lh = s.fontSize * LINE_HEIGHT;
  const font = fontOf(s);
  const labelW = lines.length ? Math.max(...lines.map((l) => measure(l, font))) + 12 : 0;
  const labelH = lines.length * lh + 4;
  const reverse = { x: -geo.startDir.x, y: -geo.startDir.y };

  return (
    <g data-id={s.id}>
      {/* generous invisible stroke so a thin line is easy to grab */}
      <path d={geo.d} fill="none" stroke="transparent" strokeWidth={Math.max(16, s.strokeWidth + 12)} pointerEvents="stroke" />
      <path
        d={geo.d}
        fill="none"
        stroke={colour}
        strokeWidth={s.strokeWidth}
        strokeDasharray={s.dashed ? `${s.strokeWidth * 3.5} ${s.strokeWidth * 2.5}` : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        pointerEvents="none"
      />
      {heads !== 'none' && (
        <polygon
          points={headPoints(geo.end, geo.endDir, s.strokeWidth)}
          fill={colour}
          stroke={colour}
          strokeWidth={1}
          strokeLinejoin="round"
          pointerEvents="all"
        />
      )}
      {heads === 'both' && (
        <polygon
          points={headPoints(geo.start, reverse, s.strokeWidth)}
          fill={colour}
          stroke={colour}
          strokeWidth={1}
          strokeLinejoin="round"
          pointerEvents="all"
        />
      )}
      {lines.length > 0 && (
        <>
          <rect
            fill={CANVAS[theme]}
            x={geo.label.x - labelW / 2}
            y={geo.label.y - labelH / 2}
            width={labelW}
            height={labelH}
            rx={4}
            pointerEvents="all"
          />
          <text
            fontFamily={FONT}
            fontSize={s.fontSize}
            fontWeight={weightOf(s)}
            fill={resolve(s.textColor, theme)}
            textAnchor="middle"
  
            style={{ whiteSpace: 'pre', userSelect: 'none' }}
            pointerEvents="none"
          >
            {lines.map((line, i) => (
              <tspan key={i} x={geo.label.x} y={geo.label.y - ((lines.length - 1) * lh) / 2 + i * lh} dy="0.35em">
                {line}
              </tspan>
            ))}
          </text>
        </>
      )}
    </g>
  );
}

export const ShapeView = memo(function ShapeView(props: Props) {
  const { shape: s, theme, hideText } = props;
  if (s.kind === 'arrow') return <Arrow {...props} />;

  const common: React.SVGAttributes<SVGElement> = {
    fill: resolve(s.fill, theme),
    stroke: resolve(s.stroke, theme),
    strokeWidth: s.strokeWidth,
    strokeDasharray: s.dashed ? `${s.strokeWidth * 3.5} ${s.strokeWidth * 2.5}` : undefined,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    pointerEvents: 'all',
  };

  const lines = hideText ? [] : layout(s);
  const lh = s.fontSize * LINE_HEIGHT;
  const free = s.kind === 'text';
  const tx = free ? s.x : s.x + s.w / 2;
  const ty = free ? s.y + lh / 2 : s.y + s.h / 2 - ((lines.length - 1) * lh) / 2;

  return (
    <g data-id={s.id}>
      {outline(s, common)}
      {lines.length > 0 && (
        <text
          fontFamily={FONT}
          fontSize={s.fontSize}
          fontWeight={weightOf(s)}
          fill={resolve(s.textColor, theme)}
          textAnchor={free ? 'start' : 'middle'}

          style={{ whiteSpace: 'pre', userSelect: 'none' }}
          pointerEvents="none"
        >
          {lines.map((line, i) => (
            <tspan key={i} x={tx} y={ty + i * lh} dy="0.35em">
              {line}
            </tspan>
          ))}
        </text>
      )}
    </g>
  );
});
