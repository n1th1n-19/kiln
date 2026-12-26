import type { Pot, Stroke } from './pot';

/** Marks are kept as points: how far round the pot, in 1024ths of a turn, and how far up, in 400ths of its height. */
export const ROUND = 1024;
export const UP = 400;
/** The most points one pot may carry, so that a full shelf still fits in the browser's storage. */
export const POINTS = 900;

/** The pot's wall laid flat: across is once round, and the first row is the foot. White is deep. */
export interface Sheet {
  canvas: HTMLCanvasElement;
  version: number;
}
const sheets = new WeakMap<Pot, Sheet>();

/** Cut a stroke into the sheet, from point `from` on. Cutting the same place twice makes it no deeper. */
function cut({ canvas }: Sheet, { repeat, at }: Stroke, from = 0) {
  const g = canvas.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighten';
  const start = Math.max(0, from - 1) * 2;
  // Bring the stroke's own turn back to the sheet, then draw each neighbour that could show.
  const home = Math.floor(at[start] / ROUND) * ROUND;
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = start; i < at.length; i += 2) [lo, hi] = [Math.min(lo, at[i] - home), Math.max(hi, at[i] - home)];
  const places: number[] = [];
  for (let k = 0; k < repeat; k++) {
    const shift = (k * ROUND) / repeat;
    for (let turn = Math.floor((lo + shift - 20) / ROUND); turn * ROUND <= hi + shift + 20; turn++) places.push(shift - home - turn * ROUND);
  }
  for (const [width, grey] of [[13, 60], [9.5, 130], [6, 205], [3, 255]]) {
    g.lineWidth = width;
    g.strokeStyle = `rgb(${grey} ${grey} ${grey})`;
    g.beginPath();
    for (const x of places) {
      g.moveTo(at[start] + x, at[start + 1]);
      if (at.length - start === 2) g.lineTo(at[start] + x + 0.01, at[start + 1]);
      for (let i = start + 2; i < at.length; i += 2) g.lineTo(at[i] + x, at[i + 1]);
    }
    g.stroke();
  }
}

export function sheetOf(pot: Pot): Sheet {
  let sheet = sheets.get(pot);
  if (!sheet) {
    const canvas = document.createElement('canvas');
    canvas.width = ROUND;
    canvas.height = UP;
    sheet = { canvas, version: 0 };
    sheets.set(pot, sheet);
    redraw(pot);
  }
  return sheet;
}

function redraw(pot: Pot) {
  const sheet = sheetOf(pot);
  const g = sheet.canvas.getContext('2d')!;
  g.globalCompositeOperation = 'source-over';
  g.fillRect(0, 0, ROUND, UP);
  for (const stroke of pot.marks) cut(sheet, stroke);
  sheet.version++;
}

const count = (pot: Pot) => pot.marks.reduce((n, { at }) => n + at.length / 2, 0);

/** Hands that carve a pot: a stroke is begun, then follows the tool. */
export class Carver {
  repeat = 1;
  private stroke?: Stroke;
  private wiped?: { pot: Pot; marks: Stroke[] };

  /** `turn` is in turns and may be more than one. False when the pot has no room for more. */
  mark(pot: Pot, turn: number, up: number): boolean {
    let a = Math.round(turn * ROUND);
    const y = Math.round(Math.min(1, Math.max(0, up)) * UP);
    const sheet = sheetOf(pot);
    if (!this.stroke) {
      if (count(pot) >= POINTS) return false;
      a = ((a % ROUND) + ROUND) % ROUND;
      this.stroke = { repeat: this.repeat, at: [a, y] };
      pot.marks.push(this.stroke);
      this.wiped = undefined;
      cut(sheet, this.stroke);
    } else {
      const { at } = this.stroke;
      const n = at.length;
      // The short way round from the last point.
      a = at[n - 2] + ((((a - at[n - 2]) % ROUND) + ROUND * 1.5) % ROUND) - ROUND / 2;
      if (Math.hypot(a - at[n - 2], y - at[n - 1]) < 7) return true;
      const level = n >= 4 && at[n - 1] === y && at[n - 3] === y && Math.sign(a - at[n - 2]) === Math.sign(at[n - 2] - at[n - 4]);
      if (level && Math.abs(a - at[n - 4]) < ROUND) at[n - 2] = a; // a level line needs only its two ends
      else {
        if (count(pot) >= POINTS) return false;
        at.push(a, y);
      }
      cut(sheet, this.stroke, at.length / 2 - 1);
    }
    sheet.version++;
    return true;
  }

  lift() {
    this.stroke = undefined;
  }

  wipe(pot: Pot) {
    if (!pot.marks.length) return;
    this.wiped = { pot, marks: pot.marks };
    pot.marks = [];
    redraw(pot);
  }

  /** Take back the last stroke, or the last wipe. */
  undo(pot: Pot) {
    if (this.wiped?.pot === pot) pot.marks = this.wiped.marks;
    else pot.marks.pop();
    this.wiped = undefined;
    redraw(pot);
  }

  canUndo(pot: Pot) {
    return pot.marks.length > 0 || this.wiped?.pot === pot;
  }
}
