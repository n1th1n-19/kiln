import { POINTS, UP } from './carving';
import { CLAYS, GLAZES } from './clays';
import { GIFTS } from './gifts';
import { clamp, ease } from './math';

/** How many widths are kept from foot to lip. */
export const RINGS = 48;
export const LOW = 0.45;
export const TALL = 2.15;
const NARROW = 0.17;
const WIDE = 1.2;

export interface Stroke {
  /** How many times it goes round the pot. */
  repeat: number;
  /** Pairs of numbers, see carving.ts. */
  at: number[];
}

/** One dip in a glaze. It covers the pot from `edge` up, 0 being the foot and 1 the lip. */
export interface Coat {
  glaze: number;
  edge: number;
}
export const EDGES = [0.33, 0.6, 0.82];

export interface Pot {
  /** Half the width at each ring, foot first. */
  widths: number[];
  height: number;
  clay: number;
  /** Three, and a later one lies over an earlier one. */
  coats: Coat[];
  marks: Stroke[];
  /** What the fire did that nobody chose. See gifts.ts. */
  gift: number;
  /** Decides where the glaze runs. */
  seed: number;
  /** Decides how it broke, see cracks.ts. 0 while it is whole. */
  crack: number;
  /** Its cracks are mended with gold. */
  gold: boolean;
}

const ring = (i: number) => i / (RINGS - 1);

/** A fresh lump, or the vase that visitors first see. */
const coatsFrom = (...glazes: number[]): Coat[] => EDGES.map((edge, i) => ({ glaze: glazes[i] ?? 0, edge }));

export function lump(clay = 0, coats = coatsFrom(2), vase = false): Pot {
  const { sin, PI } = Math;
  const shape = (y: number) =>
    vase ? 0.5 + 0.34 * sin(y * PI * 1.05 + 0.15) - 0.2 * ease(0.55, 0.92, y) + 0.1 * ease(0.9, 1, y) : 0.74 - 0.1 * y * y;
  return {
    widths: Array.from({ length: RINGS }, (_, i) => shape(ring(i))),
    height: vase ? 1.65 : 0.8,
    clay,
    coats: coats.map((c) => ({ ...c })),
    marks: [],
    gift: 0,
    seed: Math.random() * 40,
    crack: 0,
    gold: false,
  };
}

/** Press or pull the wall at `y` towards `x` for `dt` seconds. */
export function press(pot: Pot, x: number, y: number, dt: number) {
  const { widths, height } = pot;
  if (y > height + 0.3 || y < -0.25) return;
  const at = clamp(y / height);
  const pull = clamp(clamp(Math.abs(x), NARROW, WIDE) - widths[Math.round(at * (RINGS - 1))], -0.5, 0.5);
  const move = pull * Math.min(1, dt * 9);
  for (let i = 0; i < RINGS; i++) {
    const d = ((ring(i) - at) * height) / 0.17;
    widths[i] = clamp(widths[i] + move * Math.exp(-d * d), NARROW, WIDE);
  }
  // Wet clay does not keep sharp corners.
  for (let i = 1; i < RINGS - 1; i++) widths[i] += ((widths[i - 1] + widths[i + 1]) / 2 - widths[i]) * Math.min(0.22, dt * 13);
}

export function raise(pot: Pot, to: number, dt: number) {
  pot.height += (clamp(to, LOW, TALL) - pot.height) * Math.min(1, dt * 7);
}

/** Notes that sound well together, whichever pots stand side by side. */
const NOTES = [67, 70, 72, 74, 77, 79, 82, 84, 86, 89, 91];

/** A large pot rings low and a small one high. */
export function noteOf({ widths, height }: Pot): number {
  const room = (widths.reduce((sum, r) => sum + r * r, 0) * height) / RINGS;
  return NOTES[clamp(Math.round(10 - 3 * Math.log2(room / 0.22)), 0, NOTES.length - 1)];
}

export const inPieces = (pot: Pot) => pot.crack > 0 && !pot.gold;

const round = (v: number) => Math.round(v * 1000) / 1000;
export const copy = (pot: Pot): Pot => ({
  ...pot,
  widths: pot.widths.map(round),
  height: round(pot.height),
  seed: round(pot.seed),
  coats: pot.coats.map((c) => ({ glaze: c.glaze, edge: round(c.edge) })),
  marks: pot.marks.map(({ repeat, at }) => ({ repeat, at: [...at] })),
});

/** Read a pot that was saved earlier, or nothing if it is damaged. */
export function readPot(from: unknown): Pot | undefined {
  if (typeof from !== 'object' || from === null) return;
  const { widths, height, clay, coats, marks = [], gift = 0, seed, crack = 0, gold = false, glaze } = from as Partial<Record<keyof Pot | 'glaze', unknown>>;
  const within = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
  const place = (v: unknown, list: readonly unknown[]): v is number => within(v, 0, list.length - 1) && Number.isInteger(v);
  if (!Array.isArray(widths) || widths.length !== RINGS || !widths.every((r) => within(r, 0.1, 1.3))) return;
  if (!within(height, 0.4, 2.2) || !place(clay, CLAYS) || !within(seed, 0, 40)) return;
  // The first pots had one glaze and nothing else.
  const dips: unknown = coats ?? (place(glaze, GLAZES) ? coatsFrom(glaze) : undefined);
  const isCoat = (c: Partial<Coat> | null): c is Coat => !!c && place(c.glaze, GLAZES) && within(c.edge, 0, 1);
  if (!Array.isArray(dips) || dips.length !== EDGES.length || !dips.every(isCoat)) return;
  const isStroke = (s: Partial<Stroke> | null): s is Stroke =>
    !!s && within(s.repeat, 1, 24) && Number.isInteger(s.repeat) && Array.isArray(s.at) && s.at.length >= 2 && s.at.length % 2 === 0 &&
    s.at.every((v, i) => Number.isInteger(v) && (i % 2 ? within(v, 0, UP) : within(v, -1e6, 1e6)));
  if (!Array.isArray(marks) || !marks.every(isStroke) || marks.reduce((n, s) => n + s.at.length, 0) > POINTS * 2) return;
  if (!within(gift, 0, GIFTS.length) || !Number.isInteger(gift)) return;
  if (!within(crack, 0, 999) || !Number.isInteger(crack) || typeof gold !== 'boolean') return;
  return { widths, height, clay, coats: dips, marks, gift, seed, crack, gold: gold && crack > 0 };
}
