import type { Theme } from './types';

/**
 * 10 hues x 5 shades = 50 colours. Each colour is defined in OKLCH so that a
 * shade has the same perceived lightness across every hue, and each theme has
 * its own lightness ramp: shade 0 is always the quietest (closest to the
 * canvas) and shade 4 the most prominent, so boards survive a theme flip.
 */
export const HUES: { name: string; label: string; h: number; gray?: boolean }[] = [
  { name: 'gray', label: 'Grey', h: 260, gray: true },
  { name: 'red', label: 'Red', h: 25 },
  { name: 'orange', label: 'Orange', h: 52 },
  { name: 'amber', label: 'Amber', h: 85 },
  { name: 'green', label: 'Green', h: 150 },
  { name: 'teal', label: 'Teal', h: 192 },
  { name: 'blue', label: 'Blue', h: 250 },
  { name: 'indigo', label: 'Indigo', h: 277 },
  { name: 'violet', label: 'Violet', h: 305 },
  { name: 'pink', label: 'Pink', h: 352 },
];
export const SHADES = [0, 1, 2, 3, 4];

const RAMP: Record<Theme, { L: number[]; C: number[] }> = {
  light: { L: [0.955, 0.89, 0.77, 0.62, 0.45], C: [0.03, 0.065, 0.115, 0.155, 0.135] },
  dark: { L: [0.28, 0.37, 0.52, 0.68, 0.84], C: [0.045, 0.075, 0.12, 0.135, 0.095] },
};

export const INK: Record<Theme, string> = { dark: '#e7e9ee', light: '#1b1e24' };

function linear(L: number, C: number, h: number): [number, number, number] {
  const hr = (h * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function oklchToHex(L: number, C: number, h: number): string {
  let rgb = linear(L, C, h);
  // Pull chroma in until the colour fits sRGB, keeping lightness and hue.
  for (let i = 0; i < 40 && rgb.some((v) => v < -0.0005 || v > 1.0005); i++) {
    C *= 0.94;
    rgb = linear(L, C, h);
  }
  return (
    '#' +
    rgb
      .map((v) => {
        const c = Math.min(1, Math.max(0, v));
        const g = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
        return Math.round(g * 255)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')
  );
}

const cache = new Map<string, string>();

export const colorRef = (hue: string, shade: number) => `${hue}-${shade}`;

export function resolve(ref: string, theme: Theme): string {
  if (ref === 'none') return 'none';
  if (ref === 'ink') return INK[theme];
  const key = theme + ref;
  let hex = cache.get(key);
  if (!hex) {
    const [name, shade] = ref.split('-');
    const hue = HUES.find((x) => x.name === name) ?? HUES[0];
    const i = Math.min(4, Math.max(0, Number(shade) || 0));
    const ramp = RAMP[theme];
    hex = oklchToHex(ramp.L[i], ramp.C[i] * (hue.gray ? 0.1 : 1), hue.h);
    cache.set(key, hex);
  }
  return hex;
}

/** Canvas background per theme. Keep in step with --canvas in styles.css. */
export const CANVAS: Record<Theme, string> = { dark: '#14161a', light: '#f6f7f9' };
