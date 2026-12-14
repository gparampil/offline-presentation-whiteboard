import type { ReactNode } from 'react';

const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 18 18',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const icon = (children: ReactNode) => <svg {...base}>{children}</svg>;

export const Icons = {
  select: icon(<path d="M4 2.5l9.5 6.2-4.3 1 2.5 4.6-1.8 1-2.5-4.7-3.4 3z" />),
  hand: icon(
    <path d="M6 9V4.2a1.1 1.1 0 012.2 0V8m0-.5V3.1a1.1 1.1 0 012.2 0V8m0-3.4a1.1 1.1 0 012.2 0v5.2c0 3-1.8 5.2-4.6 5.2-2.2 0-3.3-.9-4.4-2.8L3.2 10.2a1.1 1.1 0 011.9-1.1L6 10.4" />,
  ),
  rect: icon(<rect x="2.5" y="4" width="13" height="10" />),
  round: icon(<rect x="2.5" y="4" width="13" height="10" rx="3.5" />),
  ellipse: icon(<circle cx="9" cy="9" r="6.5" />),
  diamond: icon(<path d="M9 2.2L15.8 9 9 15.8 2.2 9z" />),
  text: icon(<path d="M4 5V3.5h10V5M9 3.5v11M7 14.5h4" />),
  arrow: icon(<path d="M3 15L15 3M8.5 3H15v6.5" />),
  line: icon(<path d="M3 15L15 3" />),
  curveArrow: icon(<path d="M3 14.5C3 8 8 4 14.500 4M11 1.500L14.500 4 11 6.500" />),
  routeElbow: icon(<path d="M2.5 13.5H7a2 2 0 002-2v-5a2 2 0 012-2h4.5" />),
  routeCurve: icon(<path d="M2.500 13.500C9 13.500 9 4.500 15.500 4.500" />),
  routeStraight: icon(<path d="M2.500 13.500L15.500 4.500" />),
  headNone: icon(<path d="M3 9h12" />),
  headEnd: icon(<path d="M3 9h11M10.5 5.500L14.500 9l-4 3.500" />),
  headBoth: icon(<path d="M4 9h10M7.500 5.500L3.500 9l4 3.500M10.500 5.500L14.500 9l-4 3.500" />),
  reset: icon(<path d="M3.500 9a5.500 5.500 0 109.400-3.900M13 2.500v3h-3" />),
  laser: icon(
    <>
      <circle cx="12.5" cy="5.5" r="2" fill="currentColor" />
      <path d="M2.5 15.5c2-.5 3-2.500 5-3s3-1 3.500-2.500" />
    </>,
  ),
  chevron: icon(<path d="M5 7.500l4 4 4-4" />),
  check: icon(<path d="M4 9.500l3.500 3.500L14 6" />),
  plus: icon(<path d="M9 4v10M4 9h10" />),
  pencil: icon(<path d="M11.500 3.500l3 3L7 14l-3.500.500L4 11z" />),
  undo: icon(<path d="M6.5 4L3 7.5 6.5 11M3.5 7.5h7a4 4 0 010 8H8" />),
  redo: icon(<path d="M11.5 4L15 7.5 11.5 11M14.5 7.5h-7a4 4 0 000 8H10" />),
  sun: icon(
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M9 1.8v1.7M9 14.5v1.7M1.8 9h1.7M14.5 9h1.7M3.9 3.9l1.2 1.2M12.9 12.9l1.2 1.2M3.9 14.1l1.2-1.2M12.9 5.1l1.2-1.2" />
    </>,
  ),
  moon: icon(<path d="M15 10.6A6.5 6.5 0 017.4 3 6.5 6.5 0 1015 10.6z" />),
  present: icon(
    <>
      <rect x="2" y="3" width="14" height="9.5" rx="1.5" />
      <path d="M9 12.5v3M6 15.5h6" />
    </>,
  ),
  trash: icon(<path d="M3.5 5h11M7 5V3.2h4V5M5 5l.7 9.8h6.6L13 5M7.6 7.8v4.4M10.4 7.8v4.4" />),
  front: icon(
    <>
      <rect x="6.5" y="6.5" width="9" height="9" rx="1.5" fill="currentColor" fillOpacity=".25" />
      <path d="M11.5 6.5V4a1.5 1.5 0 00-1.5-1.5H4A1.5 1.5 0 002.5 4v6A1.5 1.5 0 004 11.5h2.5" />
    </>,
  ),
  back: icon(
    <>
      <rect x="2.5" y="2.5" width="9" height="9" rx="1.5" fill="currentColor" fillOpacity=".25" />
      <path d="M6.5 11.5V14A1.5 1.5 0 008 15.5h6a1.5 1.5 0 001.5-1.5V8A1.5 1.5 0 0014 6.5h-2.5" />
    </>,
  ),
  alignLeft: icon(<path d="M3 2.5v13M6 5h8v3H6zM6 10.5h5v3H6z" />),
  alignCenter: icon(<path d="M9 2.5v13M4.5 5h9v3h-9zM6 10.5h6v3H6z" />),
  alignRight: icon(<path d="M15 2.5v13M4 5h8v3H4zM7 10.5h5v3H7z" />),
  alignTop: icon(<path d="M2.5 3h13M5 6v8h3V6zM10.5 6v5h3V6z" />),
  alignMiddle: icon(<path d="M2.5 9h13M5 4.5v9h3v-9zM10.5 6v6h3V6z" />),
  alignBottom: icon(<path d="M2.5 15h13M5 4v8h3V4zM10.5 7v5h3V7z" />),
  distributeH: icon(<path d="M2.5 2.5v13M15.500 2.500v13M7 5.5h4v7H7z" />),
  distributeV: icon(<path d="M2.5 2.5h13M2.5 15.5h13M5.5 7h7v4h-7z" />),
  dashed: icon(<path d="M2.5 9h3M7.5 9h3M12.5 9h3" />),
  none: icon(<path d="M3.5 14.5l11-11" />),
};
