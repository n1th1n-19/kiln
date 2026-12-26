import { dice } from './math';
import { RINGS, type Pot } from './pot';

/** How many pieces a pot breaks into. The shader has the same number. */
export const PIECES = 12;

/** For each piece, a point on the wall (x, y, z) and how far it slips out of place. A piece is all that lies nearest its point. */
export function piecesOf({ crack, widths, height }: Pot): number[] {
  const next = dice(crack);
  const hit = { round: next() * Math.PI * 2, up: 0.4 + next() * 0.35 };
  return Array.from({ length: PIECES }, (_, i) => {
    // Small pieces where it was hit, and large ones farther away.
    const near = i < 5;
    const round = hit.round + (near ? (next() - 0.5) * 1.7 : ((i - 4 + next() * 0.7) * Math.PI * 2) / 8);
    const up = near ? hit.up + (next() - 0.5) * 0.45 : (i % 2 ? 0.12 : 0.62) + next() * 0.3;
    const width = widths[Math.round(up * (RINGS - 1))];
    return [Math.cos(round) * width, up * height, Math.sin(round) * width, (next() - 0.4) * 0.11];
  }).flat();
}
