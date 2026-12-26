import { copy, readPot, type Pot } from './pot';
import type { Sound } from './sound';

const KEY = 'kiln-tune';
const MOST_NOTES = 600;
const LONGEST = 180_000; // ms
/** How long the last pot is left to ring. */
const RINGING = 1200;
/** Notes are handed over this early (ms), because the sound clock keeps time even when the page is busy. */
const AHEAD = 300;

export interface Tune {
  /** Copies of the pots it was played on, so that it still sounds right after they leave the shelf. */
  pots: Pot[];
  /** When, in ms, and which of the pots. */
  notes: [number, number][];
}

export function readTune(from: unknown): Tune | undefined {
  if (typeof from !== 'object' || from === null) return;
  const { pots, notes } = from as { pots?: unknown; notes?: unknown };
  if (!Array.isArray(pots) || !Array.isArray(notes) || !notes.length || notes.length > MOST_NOTES) return;
  const good = pots.map(readPot).filter((p) => p !== undefined);
  let last = 0;
  const isNote = (n: unknown): n is [number, number] => {
    if (!Array.isArray(n) || !Number.isInteger(n[0]) || !(n[0] >= last) || n[0] > LONGEST || !good[n[1]]) return false;
    last = n[0];
    return true;
  };
  return good.length === pots.length && notes.every(isNote) ? { pots: good, notes } : undefined;
}

/** Records what is played on the pots, and plays it back. */
export class Tape {
  state: 'idle' | 'recording' | 'playing' = 'idle';
  /** Your own last tune. */
  private own?: Tune;
  /** A tune that came in a link. */
  guest?: Tune;
  onChange = () => {};
  onNote = (_pot: Pot, _wait: number) => {};
  /** The recording has reached its limit, and stopped. */
  onFull = () => {};
  private taking?: Tune;
  private readonly known = new Map<Pot, number>();
  private began = 0;
  private timer = 0;
  private readonly sound: Sound;

  constructor(sound: Sound) {
    this.sound = sound;
    sound.onRing = (pot) => this.hear(pot);
    try {
      this.own = readTune(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      // No tune yet.
    }
  }

  get tune() {
    return this.guest ?? this.own;
  }

  private to(state: Tape['state']) {
    clearTimeout(this.timer);
    this.state = state;
    this.onChange();
  }

  record() {
    this.stop();
    this.taking = { pots: [], notes: [] };
    this.known.clear();
    this.to('recording');
  }

  private hear(pot: Pot) {
    if (this.state !== 'recording' || !this.taking) return;
    const { pots, notes } = this.taking;
    const now = performance.now();
    if (!notes.length) {
      this.began = now; // the tune starts with its first note
      this.timer = window.setTimeout(() => this.fill(), LONGEST);
    }
    let i = this.known.get(pot);
    if (i === undefined) {
      this.known.set(pot, (i = pots.length));
      pots.push(copy(pot));
    }
    notes.push([Math.min(LONGEST, Math.round(now - this.began)), i]);
    if (notes.length >= MOST_NOTES) this.fill();
  }

  private fill() {
    this.stop();
    this.onFull();
  }

  play() {
    this.stop();
    const { tune } = this;
    if (!tune) return;
    const began = performance.now() + AHEAD;
    const next = (i: number) => {
      if (i === tune.notes.length) {
        this.timer = window.setTimeout(() => this.to('idle'), RINGING);
        return;
      }
      const [ms, which] = tune.notes[i];
      this.timer = window.setTimeout(() => {
        const pot = tune.pots[which];
        const wait = Math.max(0, began + ms - performance.now());
        this.sound.ring(pot, 0.7, 0, wait / 1000);
        this.onNote(pot, wait);
        next(i + 1);
      }, began + ms - AHEAD - performance.now());
    };
    this.to('playing');
    next(0);
  }

  /** Stop recording or playing. An empty recording leaves the old tune alone. */
  stop() {
    if (this.taking?.notes.length) {
      this.own = this.taking;
      this.guest = undefined;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.own));
      } catch {
        // It lasts until the page closes.
      }
    }
    this.taking = undefined;
    if (this.state !== 'idle') this.to('idle');
  }
}
