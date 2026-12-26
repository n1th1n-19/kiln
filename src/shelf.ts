import { CLAYS, GLAZES } from './clays';
import { GIFTS } from './gifts';
import { packPot } from './pack';
import { inPieces, noteOf, readPot, type Pot } from './pot';
import type { Renderer } from './renderer';
import type { Sound } from './sound';

const KEY = 'kiln-shelf';
export const ROOM = 24;
const NAMES = ['C', 'C sharp', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'];

/** For example: Porcelain, honey over cobalt, with crystals. Rings G */
export function describe(pot: Pot): string {
  const glazes = pot.coats.filter((c) => c.glaze).map((c) => GLAZES[c.glaze].name.toLowerCase());
  const parts = [CLAYS[pot.clay].name, glazes.reverse().join(' over ') || 'no glaze'];
  if (pot.gift) parts.push(`with ${GIFTS[pot.gift - 1].name}`);
  if (inPieces(pot)) return `${parts.join(', ')}, in pieces`;
  if (pot.gold) parts.push('mended with gold');
  return `${parts.join(', ')}. Rings ${NAMES[noteOf(pot) % 12]}`;
}

/** The pots you have fired. They stand on a plank and ring when touched. */
export class Shelf {
  readonly pots: Pot[] = [];
  /** Pots that came with a tune. While they visit, they stand here instead of yours. */
  guests?: Pot[];
  onPick = (_: Pot) => {};
  private readonly list: HTMLElement;
  private readonly renderer: Renderer;
  private readonly sound: Sound;
  private readonly pictures = new WeakMap<Pot, HTMLCanvasElement>();
  private last?: Pot;

  constructor(list: HTMLElement, renderer: Renderer, sound: Sound) {
    this.list = list;
    this.renderer = renderer;
    this.sound = sound;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) this.pots = saved.map(readPot).filter((p) => p !== undefined).slice(0, ROOM);
    } catch {
      // Storage is off or damaged, so start with an empty shelf.
    }
    // Slide a mouse along the shelf to run over the pots. A finger scrolls it instead.
    list.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || !(e.buttons & 1)) return;
      const pot = this.potAt(e.target);
      if (pot && pot !== this.last) this.ring(pot);
    });
    list.addEventListener('pointerdown', (e) => {
      const pot = this.potAt(e.target);
      sound.wake();
      if (pot && e.pointerType === 'mouse') this.ring(pot);
    });
    list.addEventListener('click', (e) => {
      const pot = this.potAt(e.target);
      if (!pot) return;
      sound.wake();
      if ((e as PointerEvent).pointerType !== 'mouse') this.ring(pot);
      this.onPick(pot);
    });
    this.draw();
  }

  get shown(): readonly Pot[] {
    return this.guests ?? this.pots;
  }

  private potAt(target: EventTarget | null) {
    const button = (target as Element | null)?.closest?.<HTMLElement>('[data-pot]');
    return button ? this.shown[Number(button.dataset.pot)] : undefined;
  }

  private ring(pot: Pot) {
    this.last = pot;
    const i = this.shown.indexOf(pot);
    this.sound.ring(pot, 0.7, this.shown.length > 1 ? (i / (this.shown.length - 1)) * 1.2 - 0.6 : 0);
    this.rock(i);
  }

  /** Rock the pot that looks just like this one, if it is here. */
  hop(pot: Pot, delay: number) {
    const like = packPot(pot);
    this.rock(this.shown.findIndex((p) => packPot(p) === like), delay);
  }

  has(pot: Pot) {
    const like = packPot(pot);
    return this.pots.some((p) => packPot(p) === like);
  }

  private rock(i: number, delay = 0) {
    const picture = this.list.children[i]?.querySelector('canvas');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      picture?.animate([{ rotate: '0deg' }, { rotate: '-3deg' }, { rotate: '2.4deg' }, { rotate: '-1.2deg' }, { rotate: '0deg' }], { duration: 420, delay });
  }

  /** False when the browser would not keep it. */
  private save(): boolean {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.pots));
      return true;
    } catch {
      return false;
    }
  }

  add(pot: Pot, at = 0): boolean {
    this.pots.splice(at, 0, pot);
    this.draw();
    return this.save();
  }

  remove(pot: Pot): number {
    const at = this.pots.indexOf(pot);
    if (at >= 0) this.pots.splice(at, 1);
    this.save();
    this.draw();
    return at;
  }

  /** Take a new picture of a pot that looks different now. */
  changed(pot: Pot) {
    this.pictures.delete(pot);
    if (!this.pots.includes(pot)) return;
    this.save();
    this.draw();
  }

  /** Point out the pot that is on the wheel. */
  mark(pot?: Pot) {
    [...this.list.children].forEach((item, i) => item.firstElementChild!.toggleAttribute('aria-current', this.shown[i] === pot));
  }

  draw() {
    this.list.replaceChildren(
      ...this.shown.map((pot, i) => {
        let picture = this.pictures.get(pot);
        if (!picture) this.pictures.set(pot, (picture = this.renderer.portrait(pot)));
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'stand';
        button.dataset.pot = String(i);
        button.setAttribute('aria-label', describe(pot));
        button.append(picture);
        const item = document.createElement('li');
        item.append(button);
        return item;
      }),
    );
  }
}
