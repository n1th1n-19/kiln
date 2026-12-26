import { clamp, ease, mix } from './math';
import { copy, lump, noteOf, press, raise, RINGS, type Pot } from './pot';
import { EYE, LENS, LOOK, type Renderer } from './renderer';
import type { Sound } from './sound';

export type State = 'wet' | 'firing' | 'fired';
const FIRING = 7; // seconds

interface Spot {
  x: number;
  y: number;
}

/** The pot in the middle of the page: throwing it, firing it and striking it. */
export class Wheel {
  pot: Pot;
  state: State = 'wet';
  /** Clay left on the wheel while another pot is being looked at. */
  waiting?: Pot;
  onChange = () => {};
  onFired = (_: Pot) => {};
  onShaped = () => {};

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
    this.hand = undefined;
    this.onChange();
  }

  fresh() {
    this.pot = lump(this.pot.clay, this.pot.glaze);
    this.waiting = undefined;
    void this.sound.play('thud', 0.7);
    this.to('wet');
  }

  fire() {
    if (this.state !== 'wet') return;
    this.began = this.time;
    this.pings = 0;
    this.to('firing');
  }

  /** Look at a fired pot. Any clay on the wheel waits. */
  show(pot: Pot) {
    if (this.state === 'firing') return;
    if (this.state === 'wet') this.waiting = this.pot;
    this.pot = pot;
    this.to('fired');
    this.strike(0);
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

  /** Where a touch meets the upright plane through the middle of the pot. */
  private spot(e: PointerEvent): Spot {
    const { left, top } = this.canvas.getBoundingClientRect();
    const k = Math.min(this.height, this.width * 1.25);
    const across = ((e.clientX - left) * 2 - this.width) / k;
    const up = (this.height - (e.clientY - top) * 2) / k + this.shift;
    const [, fy, fz] = LOOK.map((v, i) => v - EYE[i]).map((v, _, f) => v / Math.hypot(...f));
    const t = -EYE[2] / (fz * LENS + fy * up);
    return { x: across * t, y: EYE[1] + (fy * LENS - fz * up) * t };
  }

  private touch(at: Spot) {
    this.hand = at;
    this.lip = at.y > this.pot.height - 0.14;
    if (this.state !== 'fired') return;
    const width = this.pot.widths[clamp(Math.round((at.y / this.pot.height) * (RINGS - 1)), 0, RINGS - 1)];
    if (Math.abs(at.x) < width + 0.15 && at.y > -0.15 && at.y < this.pot.height + 0.25) this.strike();
  }

  private lift() {
    if (this.hand && this.state === 'wet') this.onShaped();
    this.hand = undefined;
  }

  private listen() {
    const { canvas, keyed } = this;
    canvas.addEventListener('pointerdown', (e) => {
      this.sound.wake();
      canvas.setPointerCapture(e.pointerId);
      this.touch(this.spot(e));
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.hand) this.hand = this.spot(e);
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
        if (this.state === 'fired' && !e.repeat) this.strike();
        return;
      }
      const wet = this.state === 'wet';
      const { widths, height } = this.pot;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        keyed.y = clamp(keyed.y + (e.key === 'ArrowUp' ? 0.08 : -0.08), 0, height);
        this.nudge = 1;
      } else if (wet && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const width = widths[Math.round(clamp(keyed.y / height) * (RINGS - 1))];
        press(this.pot, width + (e.key === 'ArrowRight' ? 0.12 : -0.12), keyed.y, 0.08);
        this.nudge = 1;
        this.onShaped();
      } else if (wet && ['+', '=', '-'].includes(e.key)) {
        raise(this.pot, height + (e.key === '-' ? -0.2 : 0.2), 0.08);
        this.onShaped();
      } else return;
      e.preventDefault();
    });
  }
  private nudge = 0;

  /** Where to show the keyboard's hand, as parts of the page, while it is in use. */
  get mark(): { x: number; y: number } | undefined {
    if (this.nudge < 0.02 || document.activeElement !== this.canvas) return;
    const { y } = this.keyed;
    const x = this.pot.widths[Math.round(clamp(y / this.pot.height) * (RINGS - 1))];
    const [, fy, fz] = LOOK.map((v, i) => v - EYE[i]).map((v, _, f) => v / Math.hypot(...f));
    const dy = y - EYE[1];
    const dz = -EYE[2];
    const deep = dy * fy + dz * fz;
    const k = Math.min(this.height, this.width * 1.25);
    return { x: (this.width + ((x * LENS) / deep) * k) / 2, y: (this.height - (((dz * fy - dy * fz) * LENS) / deep - this.shift) * k) / 2 };
  }

  frame(dt: number) {
    const { pot, sound } = this;
    this.time += dt;
    if (this.state === 'wet' && this.hand) {
      if (this.lip) raise(pot, this.hand.y, dt);
      press(pot, this.hand.x, this.hand.y, dt);
    }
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
    const pace = this.state === 'wet' ? (this.calm.matches ? 0.8 : 4.2) : this.calm.matches ? 0 : 0.35;
    this.speed += (pace - this.speed) * Math.min(1, dt * 1.6);
    this.turn = (this.turn + this.speed * dt) % (Math.PI * 2);
    this.ringing *= Math.exp(-dt * 2.6);
    this.nudge *= Math.exp(-dt * 0.8);
    sound.level('wheel', this.state === 'wet' ? (this.hand ? 0.5 : 0.22) : 0, this.hand ? 0.94 : 1);
    sound.level('fire', heat * 1.5);

    // Draw fewer pixels when frames come slowly.
    this.slow = mix(this.slow, dt, 0.06);
    if (this.slow > 0.03 && this.detail > 0.35) {
      this.detail *= 0.8;
      this.slow = 0.016;
      this.fit();
    }
    const ringing = this.calm.matches ? 0 : this.ringing;
    this.renderer.draw(this.pot, { turn: this.turn, fired, heat, ringing, time: this.time % 1000, shift: this.shift });
  }

  get note() {
    return noteOf(this.pot);
  }
}
