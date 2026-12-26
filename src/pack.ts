import { copy, readPot, type Pot } from './pot';
import { readTune, type Tune } from './tune';

// A pot or a tune, made small enough to travel inside a link. Numbers are kept as thousandths, and most as the
// step from the one before, so that nearly all of them fit in one byte. Nothing is lost.
// Version 1 had no cracks.
const VERSION = 2;

class Writer {
  private readonly bytes: number[] = [];
  /** A whole number, 0 or more. */
  add(n: number) {
    for (; n > 127; n = Math.floor(n / 128)) this.bytes.push((n % 128) + 128);
    this.bytes.push(n);
  }
  /** A whole number that may be below 0. */
  step(n: number) {
    this.add(n < 0 ? -2 * n - 1 : 2 * n);
  }
  get text() {
    return btoa(this.bytes.map((b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }
}

class Reader {
  private readonly bytes: string;
  private at = 0;
  constructor(text: string) {
    this.bytes = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  }
  next(): number {
    let n = 0;
    for (let scale = 1; ; scale *= 128) {
      if (this.at >= this.bytes.length || scale > 2 ** 35) throw new Error('This link is cut short');
      const byte = this.bytes.charCodeAt(this.at++);
      n += (byte % 128) * scale;
      if (byte < 128) return n;
    }
  }
  step(): number {
    const n = this.next();
    return n % 2 ? -(n + 1) / 2 : n / 2;
  }
  /** Read a list, refusing one that is too long to be real. */
  list<T>(most: number, read: () => T): T[] {
    const n = this.next();
    if (n > most) throw new Error('This link is damaged');
    return Array.from({ length: n }, read);
  }
}

const fine = (v: number) => Math.round(v * 1000);

function writePot(to: Writer, pot: Pot) {
  let last = 0;
  to.add(pot.widths.length);
  for (const width of pot.widths) {
    to.step(fine(width) - last);
    last = fine(width);
  }
  for (const n of [fine(pot.height), pot.clay, pot.gift, fine(pot.seed), pot.coats.length]) to.add(n);
  for (const { glaze, edge } of pot.coats) for (const n of [glaze, fine(edge)]) to.add(n);
  to.add(pot.marks.length);
  for (const { repeat, at } of pot.marks) {
    to.add(repeat);
    to.add(at.length / 2);
    at.forEach((n, i) => to.step(n - (at[i - 2] ?? 0)));
  }
  to.add(pot.crack * 2 + Number(pot.gold));
}

function takePot(from: Reader, version: number): Pot {
  let last = 0;
  const widths = from.list(200, () => (last += from.step()) / 1000);
  const [height, clay, gift, seed] = [from.next() / 1000, from.next(), from.next(), from.next() / 1000];
  const coats = from.list(9, () => ({ glaze: from.next(), edge: from.next() / 1000 }));
  const marks = from.list(1000, () => {
    const repeat = from.next();
    const at: number[] = [];
    from.list(2000, () => at.push(from.step() + (at.at(-2) ?? 0), from.step() + (at.at(-1) ?? 0)));
    return { repeat, at };
  });
  const mend = version > 1 ? from.next() : 0;
  const pot = readPot({ widths, height, clay, gift, seed, coats, marks, crack: Math.floor(mend / 2), gold: mend % 2 === 1 });
  if (!pot) throw new Error('This link is damaged');
  return pot;
}

export function packPot(pot: Pot): string {
  const to = new Writer();
  to.add(VERSION);
  writePot(to, copy(pot));
  return to.text;
}

export function packTune({ pots, notes }: Tune): string {
  const to = new Writer();
  to.add(VERSION);
  to.add(pots.length);
  for (const pot of pots) writePot(to, copy(pot));
  to.add(notes.length);
  notes.forEach(([ms, pot], i) => {
    to.add(ms - (notes[i - 1]?.[0] ?? 0));
    to.add(pot);
  });
  return to.text;
}

export type Parcel = { pot: Pot } | { tune: Tune };

/** Open the end of a link, `#pot=...` or `#tune=...`. Undefined if it holds neither, 'damaged' if it cannot be read. */
export function unpack(hash: string): Parcel | 'damaged' | undefined {
  const [, kind, text] = /^#(pot|tune)=(.*)$/.exec(hash) ?? [];
  if (!kind) return;
  try {
    const from = new Reader(text);
    const version = from.next();
    if (version < 1 || version > VERSION) return 'damaged';
    if (kind === 'pot') return { pot: takePot(from, version) };
    const pots = from.list(100, () => takePot(from, version));
    let ms = 0;
    const tune = readTune({ pots, notes: from.list(5000, () => [(ms += from.next()), from.next()]) });
    return tune ? { tune } : 'damaged';
  } catch {
    return 'damaged';
  }
}
