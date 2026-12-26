import { GIFTS } from './gifts';
import { clamp, dice } from './math';
import { copy, EDGES, RINGS, type Pot, type Stroke } from './pot';

/** Half widths from foot to lip, evenly spaced, and a height. */
const FORMS: readonly [number, ...number[]][] = [
  [1.75, 0.44, 0.74, 0.98, 1.1, 1.1, 0.98, 0.76, 0.52, 0.53], // moon jar
  [2.08, 0.52, 0.78, 0.9, 0.86, 0.66, 0.42, 0.27, 0.22, 0.24, 0.33], // bottle
  [0.88, 0.36, 0.44, 0.7, 0.9, 1.03, 1.12, 1.17], // bowl
  [2.02, 0.48, 0.5, 0.6, 0.76, 0.94, 1.02, 0.88, 0.5, 0.32, 0.37], // plum vase
  [1.05, 0.42, 0.6, 0.72, 0.76, 0.75, 0.74, 0.77], // tea bowl
  [2.05, 0.56, 0.86, 0.94, 0.8, 0.52, 0.46, 0.58, 0.56, 0.38, 0.25, 0.28], // gourd
  [1.85, 0.42, 0.5, 0.74, 0.96, 1.0, 0.84, 0.56, 0.42, 0.47, 0.62], // baluster
  [1.5, 0.62, 0.66, 0.63, 0.58, 0.55, 0.58, 0.67], // beaker
];
/** A clay, and glazes that look well on it. */
const DRESS: readonly [number, ...number[]][] = [[2, 2], [1, 1], [0, 5, 2], [1, 6, 4], [2, 7, 5], [2, 3], [0, 4, 6], [1, 5, 1, 2], [0]];

const ring = (y: number): Stroke => ({ repeat: 1, at: [0, y, 1024, y] });
const line = (repeat: number, ...at: number[]): Stroke => ({ repeat, at });
const wave = (repeat: number, y: number, tall: number): Stroke => {
  const wide = 1024 / repeat;
  return { repeat, at: Array.from({ length: 17 }, (_, i) => [Math.round((i / 16) * wide), Math.round(y + tall * Math.sin((i / 8) * Math.PI))]).flat() };
};
const leaf = (repeat: number, y: number, tall: number): Stroke[] => {
  const half = Math.round(1024 / repeat / 2.6);
  const side = (way: number) => line(repeat, ...[0, 0.25, 0.5, 0.75, 1].flatMap((t) => [Math.round(200 + way * half * Math.sin(t * Math.PI)), Math.round(y + t * tall)]));
  return [side(1), side(-1), line(repeat, 200, y, 200, Math.round(y + tall * 0.7))];
};
const CARVED: readonly Stroke[][] = [
  [],
  [ring(250), ring(268), ring(286)],
  [ring(290), wave(6, 240, 32), wave(6, 240, -32), ring(190)],
  [...leaf(12, 150, 120), ring(135), ring(285)],
  [],
  [ring(280), line(24, 0, 170, 43, 265), line(24, 43, 170, 0, 265), ring(155)],
  [wave(8, 230, 18), wave(8, 205, 18), wave(8, 180, 18)],
];

/** The date on the visitor's own calendar, as days since 1970. */
export function today(now = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000;
}

/** The pot of a day. It is the same for everyone who has that date. */
export function potOf(day: number): Pot {
  const next = dice(day);
  const [tall, ...form] = FORMS[(day * 3) % FORMS.length];
  const [clay, ...glazes] = DRESS[(day * 4) % DRESS.length];
  const stout = 0.94 + next() * 0.12;
  const at = (i: number) => form[clamp(i, 0, form.length - 1)];
  const widths = Array.from({ length: RINGS }, (_, k) => {
    // A smooth curve through the widths.
    const x = (k / (RINGS - 1)) * (form.length - 1);
    const i = Math.min(form.length - 2, Math.floor(x));
    const t = x - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return clamp((b + (t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) / 2) * stout, 0.17, 1.2);
  });
  const edges = [0.12 + next() * 0.2, 0.5 + next() * 0.15, 0.78 + next() * 0.08];
  const lucky = next() < 0.35;
  const mended = next() < 0.15;
  return copy({
    widths,
    height: clamp(tall * (0.94 + next() * 0.12), 0.45, 2.15),
    clay,
    coats: EDGES.map((_, i) => ({ glaze: glazes[i] ?? 0, edge: edges[i] })),
    marks: CARVED[(day * 2) % CARVED.length],
    gift: !lucky ? 0 : glazes.length ? 1 + Math.floor(next() * 5) : GIFTS.findIndex((g) => g.bare) + 1,
    seed: next() * 40,
    crack: mended ? 1 + Math.floor(next() * 999) : 0,
    gold: mended,
  });
}
