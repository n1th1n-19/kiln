import { Carver } from './carving';
import { chance } from './gifts';
import { clamp, ease, mix } from './math';
import { copy, inPieces, lump, noteOf, press, raise, RINGS, type Pot } from './pot';
import { EYE, LENS, LOOK, type Mending, type Renderer } from './renderer';
import type { Sound } from './sound';

export type State = 'wet' | 'firing' | 'fired';
/** What a hand does to wet clay. */
export type Task = 'shape' | 'carve' | 'glaze';
const FIRING = 7; // seconds

interface Spot {
  x: number;
  y: number;
}

/** The pot in the middle of the page: throwing it, firing it and striking it. */
export class Wheel {
  pot: Pot;
  state: State = 'wet';
  task: Task = 'shape';
  /** While carving, the wheel can turn under the tool or stand still for drawing. */
  still = false;
  /** The coat of glaze whose edge the hand moves. */
  coat = 0;
  readonly carver = new Carver();
  onFull = () => {};
  /** Clay left on the wheel while another pot is being looked at. */
  waiting?: Pot;
  onChange = () => {};
  onFired = (_: Pot) => {};
  onShaped = () => {};
  onMended = (_: Pot) => {};

  /** How far the mending of a broken pot has come. */
  private mending: Mending = { apart: 1, poured: 0, pour: [0, 0, 0] };
  private pouring = false;

  /** Where the last touch was, for a tool that stays put while the clay moves under it. */
  private tip?: { x: number; y: number };
  /** Turning a still pot by dragging beside it. */
  private spinning = false;
  /** The space bar holds the carving tool down. */
  private keyDown = false;
  private hand?: Spot;
  private lip = false;
  private began = 0;
  private time = 0;
  private turn = 0;
  private speed = 0;
  private ringing = 0;
  private pings = 0;
  private width = 1;
  private height = 1;
  private shift = 0;
  private detail = 1;
  private slow = 0.016;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: Renderer;
  private readonly sound: Sound;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Where the arrow keys have moved the hand to. */
  private readonly keyed: Spot = { x: 0.8, y: 0.9 };

  constructor(canvas: HTMLCanvasElement, renderer: Renderer, sound: Sound, pot: Pot) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.sound = sound;
    this.pot = pot;
    this.listen();
    new ResizeObserver(() => this.fit()).observe(canvas);
  }

  private to(state: State) {
    this.state = state;
    this.letGo();
    this.onChange();
  }

  private letGo() {
    this.hand = this.tip = undefined;
    this.spinning = this.keyDown = this.pouring = false;
    this.carver.lift();
  }

  setTask(task: Task) {
    this.letGo();
    this.task = task;
  }

  fresh() {
    this.pot = lump(this.pot.clay, this.pot.coats);
    this.waiting = undefined;
    void this.sound.play('thud', 0.7);
    this.to('wet');
  }

  fire() {
    if (this.state !== 'wet') return;
    this.began = this.time;
    this.pot.gift = chance(this.pot);
    this.pings = 0;
    this.to('firing');
  }

  /** Look at a fired pot. Any clay on the wheel waits. */
  show(pot: Pot) {
    if (this.state === 'firing') return;
    if (this.state === 'wet') this.waiting = this.pot;
    this.pot = pot;
    this.mending = { apart: 1, poured: 0, pour: [0, 0, 0] };
    this.to('fired');
    this.strike(0);
  }

  /** Drop the pot. */
  smash() {
    if (this.state !== 'fired' || this.pot.crack) return;
    this.pot.crack = 1 + Math.floor(Math.random() * 999);
    this.mending = { apart: 0, poured: 0, pour: [0, 0, 0] };
    this.ringing = 0;
    void this.sound.play('break', 0.9);
  }

  /** Pour gold into the cracks for as long as this goes on. It starts at a point on the skin. */
  private pourAt(up: number, round: number) {
    this.pouring = true;
    if (this.mending.poured) return;
    const width = this.pot.widths[Math.round(clamp(up) * (RINGS - 1))];
    const a = round + this.turn;
    this.mending.pour = [Math.cos(a) * width, up * this.pot.height, Math.sin(a) * width];
    void this.sound.play('ping0', 0.25, { rate: 0.8 });
  }

  private mend(dt: number) {
    const { pot, mending } = this;
    if (this.pouring && mending.apart > 0) {
      mending.apart = Math.max(0, mending.apart - dt * 1.6);
      if (!mending.apart) void this.sound.play('ping2', 0.3, { rate: 0.8 });
    } else if (this.pouring) mending.poured += dt * 1.1;
    else if (!mending.poured) mending.apart = Math.min(1, mending.apart + dt * 7); // let go too soon, and it falls open
    if (mending.poured < Math.hypot(pot.height, 2 * Math.max(...pot.widths)) + 0.05) return;
    pot.gold = true;
    this.letGo();
    this.strike();
    this.onMended(pot);
  }

  goBack() {
    if (!this.waiting) return;
    this.pot = this.waiting;
    this.waiting = undefined;
    this.to('wet');
  }

  strike(volume = 0.75) {
    this.ringing = 1;
    if (volume) this.sound.ring(this.pot, volume);
  }

  private fit() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.shift = this.height > this.width ? 0.1 : -0.02;
    // Two pixels for each point keeps the edges smooth.
    const scale = Math.max(1.5, Math.min(2, devicePixelRatio)) * this.detail;
    this.canvas.width = Math.max(1, Math.round(this.width * scale));
    this.canvas.height = Math.max(1, Math.round(this.height * scale));
  }

  /** The way a touch points into the scene. */
  private ray({ x, y }: { x: number; y: number }) {
    const k = Math.min(this.height, this.width * 1.25);
    const up = (this.height - y * 2) / k + this.shift;
    const [, fy, fz] = LOOK.map((v, i) => v - EYE[i]).map((v, _, f) => v / Math.hypot(...f));
    return { x: (x * 2 - this.width) / k, y: fy * LENS - fz * up, z: fz * LENS + fy * up };
  }

  private point(e: PointerEvent) {
    const { left, top } = this.canvas.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }

  /** Where a touch meets the upright plane through the middle of the pot. */
  private spot(at: { x: number; y: number }): Spot {
    const d = this.ray(at);
    const t = -EYE[2] / d.z;
    return { x: d.x * t, y: EYE[1] + d.y * t };
  }

  /** Where a touch lands on the pot's skin: how far up, and how far round from its right-hand side. */
  private land(at: { x: number; y: number }): { up: number; round: number } | undefined {
    const d = this.ray(at);
    const { widths, height } = this.pot;
    for (let t = (EYE[2] - 1.3) / -d.z; ; t += 0.004) {
      const z = EYE[2] + d.z * t;
      if (z < -0.2) return;
      const x = d.x * t;
      const up = (EYE[1] + d.y * t) / height;
      if (up < 0 || up > 1) continue;
      if (Math.hypot(x, z) < widths[Math.round(up * (RINGS - 1))]) return { up, round: Math.atan2(z, x) };
    }
  }

  private carve(up: number, round: number) {
    if (!this.carver.mark(this.pot, (round + this.turn) / (Math.PI * 2), up)) this.onFull();
  }

  private touch(point: { x: number; y: number }) {
    const at = this.spot(point);
    if (this.state === 'wet' && this.task !== 'shape') {
      this.tip = point;
      this.spinning = this.task === 'carve' && !this.land(point);
      return;
    }
    this.hand = at;
    this.lip = at.y > this.pot.height - 0.14;
    if (this.state !== 'fired') return;
    const width = this.pot.widths[clamp(Math.round((at.y / this.pot.height) * (RINGS - 1)), 0, RINGS - 1)];
    if (Math.abs(at.x) < width + 0.15 && at.y > -0.15 && at.y < this.pot.height + 0.25) {
      if (!inPieces(this.pot)) return this.strike();
      const land = this.land(point);
      this.pourAt(land?.up ?? clamp(at.y / this.pot.height), land?.round ?? Math.PI / 2);
    }
  }

  private lift() {
    const worked = (this.hand || this.tip) && this.state === 'wet';
    this.letGo();
    if (worked) this.onShaped();
  }

  private listen() {
    const { canvas, keyed } = this;
    canvas.addEventListener('pointerdown', (e) => {
      this.sound.wake();
      canvas.setPointerCapture(e.pointerId);
      this.touch(this.point(e));
    });
    canvas.addEventListener('pointermove', (e) => {
      const point = this.point(e);
      if (this.hand) this.hand = this.spot(point);
      if (!this.tip) return;
      if (this.spinning) this.turn -= (point.x - this.tip.x) * 0.009;
      this.tip = point;
    });
    canvas.addEventListener('pointerup', () => {
      this.sound.wake();
      this.lift();
    });
    canvas.addEventListener('pointercancel', () => this.lift());
    canvas.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.sound.wake();
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (this.state === 'fired' && !e.repeat) {
          if (inPieces(this.pot)) this.pourAt(clamp(this.keyed.y / this.pot.height), Math.PI / 2);
          else this.strike();
        }
        if (this.state === 'wet' && this.task === 'carve') this.keyDown = true;
        return;
      }
      const wet = this.state === 'wet';
      const { widths, height } = this.pot;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const step = e.key === 'ArrowUp' ? 1 : -1;
        this.nudge = 1;
        if (wet && this.task === 'glaze') {
          const coat = this.pot.coats[this.coat];
          coat.edge = clamp(coat.edge + step * 0.03);
          keyed.y = coat.edge * height;
          this.onShaped();
        } else keyed.y = clamp(keyed.y + step * (this.task === 'carve' ? 0.03 : 0.08), 0, height);
      } else if (wet && this.task === 'carve' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        this.turn += e.key === 'ArrowRight' ? -0.06 : 0.06;
        this.nudge = 1;
      } else if (wet && this.task === 'shape' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const width = widths[Math.round(clamp(keyed.y / height) * (RINGS - 1))];
        press(this.pot, width + (e.key === 'ArrowRight' ? 0.12 : -0.12), keyed.y, 0.08);
        this.nudge = 1;
        this.onShaped();
      } else if (wet && this.task === 'shape' && ['+', '=', '-'].includes(e.key)) {
        raise(this.pot, height + (e.key === '-' ? -0.2 : 0.2), 0.08);
        this.onShaped();
      } else return;
      e.preventDefault();
    });
    const release = () => {
      if (this.pouring) this.letGo();
      if (!this.keyDown) return;
      this.letGo();
      this.onShaped();
    };
    canvas.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') release();
    });
    canvas.addEventListener('blur', release);
  }
  private nudge = 0;

  /** Where to show the keyboard's hand, as parts of the page, while it is in use. */
  get mark(): { x: number; y: number } | undefined {
    if (this.nudge < 0.02 || document.activeElement !== this.canvas) return;
    const { y } = this.keyed;
    const width = this.pot.widths[Math.round(clamp(y / this.pot.height) * (RINGS - 1))];
    const front = this.state === 'wet' && this.task !== 'shape';
    const x = front ? 0 : width;
    const [, fy, fz] = LOOK.map((v, i) => v - EYE[i]).map((v, _, f) => v / Math.hypot(...f));
    const dy = y - EYE[1];
    const dz = (front ? width : 0) - EYE[2];
    const deep = dy * fy + dz * fz;
    const k = Math.min(this.height, this.width * 1.25);
    return { x: (this.width + ((x * LENS) / deep) * k) / 2, y: (this.height - (((dz * fy - dy * fz) * LENS) / deep - this.shift) * k) / 2 };
  }

  /** Leaves the graphics chip to someone else, such as a video being made. */
  resting = false;

  frame(dt: number) {
    if (this.resting) return;
    const { pot, sound } = this;
    this.time += dt;
    if (this.state === 'wet' && this.hand) {
      if (this.lip) raise(pot, this.hand.y, dt);
      press(pot, this.hand.x, this.hand.y, dt);
    }
    if (this.state === 'wet' && this.tip) {
      if (this.task === 'glaze') pot.coats[this.coat].edge = clamp(this.spot(this.tip).y / pot.height);
      else if (!this.spinning) {
        const at = this.land(this.tip);
        if (at) this.carve(at.up, at.round);
        else this.carver.lift();
      }
    }
    if (this.keyDown) {
      this.nudge = 1;
      this.carve(this.keyed.y / pot.height, Math.PI / 2);
    }
    if (inPieces(this.pot)) this.mend(dt);
    let heat = 0;
    let fired = this.state === 'fired' ? 1 : 0;
    if (this.state === 'firing') {
      const k = (this.time - this.began) / FIRING;
      heat = ease(0, 0.28, k) * (1 - ease(0.6, 0.95, k));
      fired = ease(0.3, 0.55, k);
      // Glaze ticks as it cools.
      if (k > 0.72 + this.pings * 0.07 && this.pings < 3) void sound.play(`ping${this.pings++}`, 0.08, { pan: Math.random() - 0.5, rate: 1.1 + Math.random() * 0.3 });
      if (k >= 1) {
        this.pot = copy(pot);
        this.to('fired');
        this.strike();
        this.onFired(this.pot);
      }
    }
    const calm = this.calm.matches;
    const wet = { shape: calm ? 0.8 : 4.2, carve: this.still ? 0 : calm ? 0.8 : 2, glaze: calm ? 0.2 : 0.6 }[this.task];
    const pace = this.state === 'wet' ? wet : calm ? 0 : 0.35;
    this.speed += (pace - this.speed) * Math.min(1, dt * 1.6);
    this.turn = (this.turn + this.speed * dt) % (Math.PI * 2);
    this.ringing *= Math.exp(-dt * 2.6);
    this.nudge *= Math.exp(-dt * 0.8);
    // The motor is quieter, and lower, when it turns slowly.
    const pressing = this.hand || (this.tip && this.task === 'carve' && !this.spinning);
    const running = Math.min(1, this.speed / 4.2);
    sound.level('wheel', this.state === 'wet' ? running * (pressing ? 0.5 : 0.22) : 0, 0.7 + 0.3 * running - (pressing ? 0.05 : 0));
    sound.level('fire', heat * 1.5);

    // Draw fewer pixels when frames come slowly.
    this.slow = mix(this.slow, dt, 0.06);
    if (this.slow > 0.03 && this.detail > 0.35) {
      this.detail *= 0.8;
      this.slow = 0.016;
      this.fit();
    }
    const ringing = calm ? 0 : this.ringing;
    this.renderer.draw(this.pot, { turn: this.turn, fired, heat, ringing, time: this.time % 1000, shift: this.shift, mending: inPieces(this.pot) ? this.mending : undefined });
  }

  get note() {
    return noteOf(this.pot);
  }
}
