import { sheetOf, type Sheet } from './carving';
import { CLAYS, GLAZES } from './clays';
import { piecesOf } from './cracks';
import { inPieces, RINGS, type Pot } from './pot';
import fragment from './pot.frag.glsl?raw';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

type Point = readonly [number, number, number];
export const EYE: Point = [0, 2.35, 6.1];
export const LOOK: Point = [0, 0.86, 0];
export const LENS = 2.55;

/** A pot on the shelf is drawn in this shape, and all to one scale, so that small pots look small. */
export const PORTRAIT = { width: 150, height: 150 };

export interface Mood {
  turn: number;
  fired: number;
  heat: number;
  ringing: number;
  time: number;
  shift: number;
  /** A broken pot, while hands are on it. */
  mending?: Mending;
}

export interface Mending {
  /** From 1, lying apart, to 0, pushed together. */
  apart: number;
  /** How far the gold has run from where it was poured. */
  poured: number;
  pour: Point;
}
const whole: Mending = { apart: 0, poured: 99, pour: [0, 0, 0] };
export const STILL: Mood = { turn: 0.6, fired: 1, heat: 0, ringing: 0, time: 0, shift: 0 };

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private readonly canvas: HTMLCanvasElement;
  /** What the marks texture holds now. */
  private cut?: { sheet: Sheet; version: number };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
    gl.useProgram(this.program);
    for (const [unit, name, filter] of [[1, 'marks', gl.LINEAR], [0, 'widths', gl.NEAREST]] as const) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.place(name), unit);
    }
  }

  private place(name: string) {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.program, name));
    return this.places.get(name)!;
  }

  private set(name: string, ...v: number[]) {
    const { gl } = this;
    const at = this.place(name);
    if (v.length === 1) gl.uniform1f(at, v[0]);
    else if (v.length === 2) gl.uniform2f(at, v[0], v[1]);
    else gl.uniform3f(at, v[0], v[1], v[2]);
  }

  private paint(pot: Pot, mood: Mood, width: number, height: number, portrait: boolean, zoom = 1) {
    const { gl } = this;
    const clay = CLAYS[pot.clay];
    if (pot.marks.length) {
      const sheet = sheetOf(pot);
      if (this.cut?.sheet !== sheet || this.cut.version !== sheet.version) {
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet.canvas);
        gl.activeTexture(gl.TEXTURE0);
        this.cut = { sheet, version: sheet.version };
      }
    }
    gl.viewport(0, 0, width, height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, RINGS, 1, 0, gl.RED, gl.FLOAT, new Float32Array(pot.widths));
    this.set('size', width, height);
    this.set('height', pot.height);
    this.set('seed', pot.seed);
    this.set('carved', pot.marks.length ? 1 : 0);
    this.set('gift', pot.gift);
    pot.coats.forEach(({ glaze, edge }, i) => {
      this.set(`coat[${i}]`, glaze ? 1 : 0, edge);
      this.set(`glaze[${i}]`, ...GLAZES[glaze].colour);
      this.set(`thin[${i}]`, ...GLAZES[glaze].thin);
    });
    this.set('wetClay', ...clay.wet);
    this.set('firedClay', ...clay.fired);
    this.set('portrait', portrait ? 1 : 0);
    this.set('eye', ...(portrait ? [0, 3.1, 9] : EYE));
    this.set('look', ...(portrait ? [0, 1.02, 0] : LOOK));
    this.set('lens', portrait ? 7.1 : LENS * zoom);
    const { mending = inPieces(pot) ? { ...whole, apart: 1, poured: 0 } : whole, ...rest } = mood;
    for (const [name, v] of Object.entries(rest)) this.set(name, v);
    this.set('broken', pot.crack ? 1 : 0);
    if (pot.crack) {
      gl.uniform4fv(this.place('shard'), piecesOf(pot));
      this.set('apart', mending.apart);
      this.set('poured', mending.poured);
      this.set('pour', ...mending.pour);
      this.set('spin', Math.cos(mood.turn), Math.sin(mood.turn));
    }
    // A large picture is drawn in strips, so that no single one keeps the graphics chip busy for too long.
    const strip = Math.ceil(1.5e6 / width);
    if (height <= strip) return void gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < height; y += strip) {
      gl.scissor(0, y, width, strip);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  draw(pot: Pot, mood: Mood, zoom = 1) {
    this.paint(pot, mood, this.canvas.width, this.canvas.height, false, zoom);
  }

  /** Wait until everything asked for is drawn. */
  finish() {
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Give the graphics memory back. */
  release() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** A small picture of a fired pot with nothing behind it. */
  portrait(pot: Pot): HTMLCanvasElement {
    const { gl } = this;
    const [w, h] = [PORTRAIT.width * 2, PORTRAIT.height * 2];
    const frame = gl.createFramebuffer();
    const store = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store);
    this.paint(pot, STILL, w, h, true);
    const image = new ImageData(w, h);
    const rows = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rows);
    for (let y = 0; y < h; y++) image.data.set(rows.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.deleteRenderbuffer(store);
    const picture = document.createElement('canvas');
    picture.width = w;
    picture.height = h;
    picture.getContext('2d')!.putImageData(image, 0, 0);
    return picture;
  }
}
