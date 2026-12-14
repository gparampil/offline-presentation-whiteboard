export type Kind = 'rect' | 'round' | 'ellipse' | 'diamond' | 'text' | 'arrow';
export type Tool = 'select' | 'hand' | Kind | 'line' | 'curve' | 'laser';
export type Theme = 'dark' | 'light';
export type Side = 'n' | 'e' | 's' | 'w';
export type Route = 'elbow' | 'curve' | 'straight';
export type Heads = 'none' | 'end' | 'both';

export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * One end of an arrow. With `id` it is attached to that shape: on a fixed
 * `side` at fraction `t` along it, or, with no side, on whichever side faces
 * the other end. x/y always hold the last resolved position.
 */
export interface End extends Pt {
  id?: string;
  side?: Side;
  t?: number;
}

export interface Shape extends Rect {
  id: string;
  kind: Kind;
  /** Colour references: 'ink' (follows theme), 'none', or '<hue>-<shade 0..4>' */
  stroke: string;
  fill: string;
  textColor: string;
  strokeWidth: number;
  dashed: boolean;
  text: string;
  fontSize: number;
  bold: boolean;
  /** Free text only: width follows the content until the user resizes it */
  auto?: boolean;
  groupId?: string;

  // ---- arrows only (x/y/w/h are then the derived bounding box) ----
  from?: End;
  to?: End;
  /** Unset = automatic: straight when both ends are loose, rounded elbow otherwise */
  route?: Route;
  heads?: Heads;
  /** Manual position of an elbow route's middle run */
  via?: { axis: 'x' | 'y'; v: number };
  /** Manual bow of a straight arrow, as the offset of its midpoint */
  bend?: number;
  /** Derived path, kept so unchanged arrows keep their identity */
  d?: string;
}

export type StyleProps = Pick<
  Shape,
  'stroke' | 'fill' | 'textColor' | 'strokeWidth' | 'dashed' | 'fontSize' | 'bold'
>;

export interface View {
  x: number;
  y: number;
  zoom: number;
}
