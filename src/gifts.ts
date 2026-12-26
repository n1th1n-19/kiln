import type { Pot } from './pot';

export interface Gift {
  name: string;
  /** What to say when the kiln door opens. */
  said: string;
  /** Happens to bare clay instead of to glaze. */
  bare?: boolean;
}

// The shader knows these by number, counting from 1, and so do saved pots. Only ever add to the end.
export const GIFTS: readonly Gift[] = [
  { name: 'crackle', said: 'The glaze shrank faster than the clay and crackled all over.' },
  { name: 'oil spots', said: 'Iron boiled up through the glaze and left silver oil spots.' },
  { name: 'hare’s fur', said: 'The glaze ran in fine streaks, like the fur of a hare.' },
  { name: 'crystals', said: 'It cooled so slowly that crystals grew in the glaze.' },
  { name: 'flambé', said: 'The flame ran short of air and flushed the glaze red and violet.' },
  { name: 'ash', said: 'Wood ash settled on the shoulders and melted into a glaze of its own.', bare: true },
];

const KEY = 'kiln-gifts';
/** The kiln gives something at least this often. */
const PATIENCE = 5;

interface Luck {
  /** Firings since the last gift. */
  dry: number;
  found: number[];
}

function luck(): Luck {
  try {
    const { dry, found } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Luck>;
    return {
      dry: typeof dry === 'number' ? dry : 0,
      found: Array.isArray(found) ? [...new Set(found)].filter((n) => Number.isInteger(n) && n >= 1 && n <= GIFTS.length) : [],
    };
  } catch {
    return { dry: 0, found: [] };
  }
}

/** Once in a while the fire does something nobody chose. Returns the number of the gift, or 0. */
export function chance(pot: Pot): number {
  const { dry, found } = luck();
  const bare = !pot.coats.some((coat) => coat.glaze);
  const possible = GIFTS.map((gift, i) => ({ gift, n: i + 1 })).filter(({ gift }) => !!gift.bare === bare);
  let n = 0;
  if (Math.random() < 0.22 || dry + 1 >= PATIENCE) {
    // One you have not seen yet is more likely.
    const fresh = possible.filter((p) => !found.includes(p.n));
    const from = fresh.length && Math.random() < 0.7 ? fresh : possible;
    n = from[Math.floor(Math.random() * from.length)].n;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ dry: n ? 0 : dry + 1, found: n ? [...new Set([...found, n])] : found }));
  } catch {
    // Without storage, luck starts again on each visit.
  }
  return n;
}

export const foundSoFar = () => luck().found.length;
