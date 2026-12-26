import { ROUND, sheetOf, UP } from './carving';
import { clamp, mix } from './math';
import { RINGS, type Pot } from './pot';

/** Millimetres for each unit. The tallest pot is 11 cm, and the widest 12 cm. */
const SCALE = 50;
const WALL = 0.085;
const FLOOR = 0.1;
const DEEP = 0.02;

/** A pot as an STL file for a 3D printer: a closed solid that stands on its foot. */
export function printable(pot: Pot): Blob {
  const { widths, height } = pot;
  const width = (y: number) => {
    const k = clamp(y / height) * (RINGS - 1);
    const i = Math.min(RINGS - 2, Math.floor(k));
    return mix(widths[i], widths[i + 1], k - i);
  };
  /** The inside keeps the same thickness everywhere, also where the wall leans. */
  const inside = (y: number) => {
    let r = Infinity;
    for (let d = -WALL; d <= WALL; d += WALL / 8) r = Math.min(r, width(y + d) - Math.sqrt(Math.max(0, WALL ** 2 - d * d)));
    return Math.max(0.01, r);
  };
  // The outline from the foot, over the lip and down to the floor inside.
  const top = height - WALL / 2;
  const middle = (width(top) + inside(top)) / 2;
  const half = (width(top) - inside(top)) / 2;
  const steps = (n: number, at: (t: number) => { r: number; y: number; skin?: boolean }) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
  const outline = [
    ...steps(160, (t) => ({ r: width(t * top), y: t * top, skin: true })),
    ...steps(8, (t) => ({ r: middle + half * Math.cos(t * Math.PI), y: top + (WALL / 2) * Math.sin(t * Math.PI) })).slice(1, -1),
    ...steps(64, (t) => ({ r: inside(mix(top, FLOOR, t)), y: mix(top, FLOOR, t) })),
  ];

  const carved = pot.marks.length ? sheetOf(pot).canvas.getContext('2d')!.getImageData(0, 0, ROUND, UP).data : undefined;
  const sides = carved ? 512 : 256;
  const place = ({ r, y, skin }: (typeof outline)[number], side: number) => {
    const turn = (side % sides) / sides;
    const cut = skin && carved ? (carved[(Math.min(UP - 1, Math.round((y / height) * UP)) * ROUND + turn * ROUND) * 4] / 255) * DEEP : 0;
    const a = turn * Math.PI * 2;
    return [(r - cut) * Math.cos(a) * SCALE, -(r - cut) * Math.sin(a) * SCALE, y * SCALE];
  };
  const rings = outline.map((point) => Array.from({ length: sides }, (_, side) => place(point, side)));
  const last = rings.length - 1;

  const count = sides * (last * 2 + 2);
  const file = new DataView(new ArrayBuffer(84 + count * 50));
  file.setUint32(80, count, true);
  let at = 84;
  const face = (a: number[], b: number[], c: number[]) => {
    // Twelve numbers: the normal, which printers work out for themselves, then the corners.
    [0, 0, 0, ...a, ...b, ...c].forEach((v, i) => file.setFloat32(at + i * 4, v, true));
    at += 50;
  };
  for (let s = 0; s < sides; s++) {
    const n = (s + 1) % sides;
    for (let i = 0; i < last; i++) {
      face(rings[i][s], rings[i + 1][s], rings[i][n]);
      face(rings[i][n], rings[i + 1][s], rings[i + 1][n]);
    }
    face([0, 0, 0], rings[0][s], rings[0][n]);
    face([0, 0, FLOOR * SCALE], rings[last][n], rings[last][s]);
  }
  return new Blob([file.buffer], { type: 'model/stl' });
}
