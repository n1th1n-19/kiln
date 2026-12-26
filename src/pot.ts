import { CLAYS, GLAZES } from './clays';
import { clamp, ease } from './math';

/** How many widths are kept from foot to lip. */
export const RINGS = 48;
export const LOW = 0.45;
export const TALL = 2.15;
const NARROW = 0.17;
const WIDE = 1.2;

export interface Pot {
  /** Half the width at each ring, foot first. */
  widths: number[];
  height: number;
  clay: number;
  glaze: number;
  /** Decides where the glaze runs. */
  seed: number;
}

const ring = (i: number) => i / (RINGS - 1);

/** A fresh lump, or the vase that visitors first see. */
export function lump(clay = 0, glaze = 2, vase = false): Pot {
  const { sin, PI } = Math;
  const shape = (y: number) =>
    vase ? 0.5 + 0.34 * sin(y * PI * 1.05 + 0.15) - 0.2 * ease(0.55, 0.92, y) + 0.1 * ease(0.9, 1, y) : 0.74 - 0.1 * y * y;
  return {
    widths: Array.from({ length: RINGS }, (_, i) => shape(ring(i))),
    height: vase ? 1.65 : 0.8,
    clay,
    glaze,
    seed: Math.random() * 40,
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

export const copy = (pot: Pot): Pot => ({ ...pot, widths: pot.widths.map((r) => Math.round(r * 1000) / 1000) });

/** Read a pot that was saved earlier, or nothing if it is damaged. */
export function readPot(from: unknown): Pot | undefined {
  if (typeof from !== 'object' || from === null) return;
  const { widths, height, clay, glaze, seed } = from as Partial<Record<keyof Pot, unknown>>;
  const within = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
  const place = (v: unknown, list: readonly unknown[]): v is number => within(v, 0, list.length - 1) && Number.isInteger(v);
  if (!Array.isArray(widths) || widths.length !== RINGS || !widths.every((r) => within(r, 0.1, 1.3))) return;
  if (!within(height, 0.4, 2.2) || !place(clay, CLAYS) || !place(glaze, GLAZES) || !within(seed, 0, 40)) return;
  return { widths, height, clay, glaze, seed };
}
