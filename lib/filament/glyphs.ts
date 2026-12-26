/**
 * The countdown numerals, drawn as one continuous stroke each: a single bent wire. Because every
 * digit has the same number of points in stroke order, any digit can bend into any other by moving
 * points, which is what lib/filament/renderer.ts does once a second.
 *
 * Units: the centre line of a digit sits in a box GLYPH_WIDTH wide and 1 high, y pointing down. The
 * wire's own thickness is added by the renderer, outside this box.
 */
export const POINTS_PER_GLYPH = 56;
export const GLYPH_WIDTH = 0.6;

type Point = readonly [number, number];

const DEG = Math.PI / 180;

/** Elliptical arc, angles in degrees, 0 = right, 90 = down (y points down), so growing angles turn clockwise. */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 3));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (from + ((to - from) * i) / steps) * DEG;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)] as const;
  });
}

function curve(a: Point, control: Point, b: Point): Point[] {
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * control[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * control[1] + t * t * b[1],
    ] as const;
  });
}

/** Wire cannot turn on the spot: every sharp corner of a stroke becomes a bend of about BEND. */
const BEND = 0.1;
function bend(stroke: Point[]): Point[] {
  const out: Point[] = [stroke[0]];
  for (let i = 1; i < stroke.length - 1; i++) {
    const [before, corner, after] = [stroke[i - 1], stroke[i], stroke[i + 1]];
    const inX = corner[0] - before[0];
    const inY = corner[1] - before[1];
    const outX = after[0] - corner[0];
    const outY = after[1] - corner[1];
    const inLength = Math.hypot(inX, inY);
    const outLength = Math.hypot(outX, outY);
    const isSharp = (inX * outX + inY * outY) / (inLength * outLength) < 0.9;
    if (!isSharp) {
      out.push(corner);
      continue;
    }
    const a = Math.min(BEND, inLength / 2) / inLength;
    const b = Math.min(BEND, outLength / 2) / outLength;
    out.push(
      ...curve([corner[0] - inX * a, corner[1] - inY * a], corner, [corner[0] + outX * b, corner[1] + outY * b]),
    );
  }
  out.push(stroke[stroke.length - 1]);
  return out;
}

const SIX: Point[] = [...curve([0.47, 0], [0.03, 0.28], [0, 0.68]), ...arc(0.3, 0.69, 0.3, 0.31, 180, -180)];

const STROKES: readonly Point[][] = [
  // 0
  [...arc(0.3, 0.3, 0.3, 0.3, 270, 180), ...arc(0.3, 0.7, 0.3, 0.3, 180, 0), ...arc(0.3, 0.3, 0.3, 0.3, 0, -90)],
  // 1
  [[0.16, 0.23], [0.42, 0], [0.42, 1]],
  // 2
  [...arc(0.3, 0.29, 0.29, 0.29, 188, 405), [0, 1], [0.6, 1]],
  // 3
  [...arc(0.29, 0.245, 0.26, 0.245, 205, 450), ...arc(0.29, 0.745, 0.3, 0.255, 270, 515)],
  // 4
  [[0.45, 1], [0.45, 0], [0, 0.7], [0.62, 0.7]],
  // 5
  [[0.54, 0], [0.1, 0], [0.06, 0.46], ...arc(0.29, 0.68, 0.3, 0.32, 222, 515)],
  // 6
  SIX,
  // 7
  [[0, 0], [0.6, 0], [0.2, 1]],
  // 8
  [
    ...arc(0.3, 0.235, 0.25, 0.235, 270, 90),
    ...arc(0.3, 0.735, 0.3, 0.265, 270, 630),
    ...arc(0.3, 0.235, 0.25, 0.235, 90, -90),
  ],
  // 9: the 6 turned upside down, stroked from the loop to the tail
  SIX.map(([x, y]) => [GLYPH_WIDTH - x, 1 - y] as const).reverse(),
];

/** Same shape, POINTS_PER_GLYPH points spaced evenly along the stroke. */
function resample(stroke: Point[]): Float32Array {
  const lengths = [0];
  for (let i = 1; i < stroke.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const out = new Float32Array(POINTS_PER_GLYPH * 2);
  let segment = 1;
  for (let i = 0; i < POINTS_PER_GLYPH; i++) {
    const at = (total * i) / (POINTS_PER_GLYPH - 1);
    while (segment < stroke.length - 1 && lengths[segment] < at) segment++;
    const span = lengths[segment] - lengths[segment - 1] || 1;
    const t = Math.min(1, Math.max(0, (at - lengths[segment - 1]) / span));
    out[i * 2] = stroke[segment - 1][0] + (stroke[segment][0] - stroke[segment - 1][0]) * t;
    out[i * 2 + 1] = stroke[segment - 1][1] + (stroke[segment][1] - stroke[segment - 1][1]) * t;
  }
  return out;
}

/** GLYPHS[digit] = x0, y0, x1, y1, ... */
export const GLYPHS: readonly Float32Array[] = STROKES.map((stroke) => resample(bend(stroke)));
