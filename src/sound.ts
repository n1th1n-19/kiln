import { CLAYS } from './clays';
import { noteOf, type Pot } from './pot';

const FILES = import.meta.glob<string>('./recordings/*.mp3', { eager: true, query: '?url', import: 'default' });
/** Where a loop turns, in seconds. The files run a little past each end, because MP3 adds silence there. */
const TURN = { wheel: 5, fire: 14 };
type Loop = keyof typeof TURN;

/** Lead a sound to the listener through a small bare room, made of fading noise. */
function furnish(at: BaseAudioContext, from: AudioNode) {
  const limit = new DynamicsCompressorNode(at, { threshold: -12, ratio: 6 });
  const length = Math.round(at.sampleRate * 1.3);
  const buffer = at.createBuffer(2, length, at.sampleRate);
  for (const side of [0, 1]) buffer.getChannelData(side).forEach((_, i, d) => (d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4));
  from.connect(limit).connect(at.destination);
  from.connect(new ConvolverNode(at, { buffer })).connect(new GainNode(at, { gain: 0.16 })).connect(limit);
}

/** The recording of a pot, and how much faster or slower to play it. */
function voice(pot: Pot) {
  const clay = CLAYS[pot.clay];
  const note = noteOf(pot);
  const near = clay.hits.reduce((a, b) => (Math.abs(b - note) < Math.abs(a - note) ? b : a));
  return { name: `${clay.name.toLowerCase()}-${near}`, rate: 2 ** ((note - near) / 12) };
}

/** Plays the recordings. Browsers allow sound only after a touch, so wake() is called from one. */
export class Sound {
  private at?: AudioContext;
  private out?: GainNode;
  private readonly clips = new Map<string, Promise<AudioBuffer>>();
  private readonly loops = new Map<Loop, { gain: GainNode; source: AudioBufferSourceNode }>();
  private quiet = false;
  /** Hears every pot that is struck. */
  onRing = (_: Pot) => {};

  get muted() {
    return this.quiet;
  }
  set muted(to: boolean) {
    this.quiet = to;
    if (this.at) this.out!.gain.setTargetAtTime(to ? 0 : 1, this.at.currentTime, 0.03);
  }

  /** Fetch everything before the first touch, so that the first pot answers at once. */
  async prepare() {
    const pots = CLAYS.flatMap((clay) => clay.hits.map((note) => `${clay.name.toLowerCase()}-${note}`));
    for (const name of [...pots, 'thud', 'wheel', 'fire', 'ping0', 'ping1', 'ping2']) await this.clip(name).catch(() => undefined);
  }

  wake() {
    if (this.at) {
      if (this.at.state !== 'running') void this.at.resume();
      return;
    }
    const at = (this.at = new AudioContext());
    this.out = new GainNode(at, { gain: this.quiet ? 0 : 1 });
    furnish(at, this.out);
    for (const name of ['wheel', 'fire'] as const) void this.run(name);
  }

  rest(yes: boolean) {
    void (yes ? this.at?.suspend() : this.at?.resume());
  }

  private clip(name: string): Promise<AudioBuffer> {
    let clip = this.clips.get(name);
    if (!clip) {
      clip = fetch(FILES[`./recordings/${name}.mp3`]).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b));
      clip.catch(() => this.clips.delete(name)); // try again next time
      this.clips.set(name, clip);
    }
    return clip;
  }

  private async run(name: Loop) {
    const buffer = await this.clip(name).catch(() => undefined);
    if (!buffer) return;
    const gain = new GainNode(this.at!, { gain: 0 });
    const source = new AudioBufferSourceNode(this.at!, { buffer, loop: true, loopStart: 0.15, loopEnd: 0.15 + TURN[name] });
    source.connect(gain).connect(this.out!);
    source.start(0, 0.15);
    this.loops.set(name, { gain, source });
  }

  /** How loud a loop is, and how fast it turns. */
  level(name: Loop, volume: number, speed = 1) {
    const loop = this.loops.get(name);
    if (!loop) return;
    loop.gain.gain.setTargetAtTime(volume, this.at!.currentTime, 0.12);
    loop.source.playbackRate.setTargetAtTime(speed, this.at!.currentTime, 0.12);
  }

  async play(name: string, volume = 0.6, { rate = 1, pan = 0, delay = 0 } = {}) {
    if (!this.at) return;
    const asked = this.at.currentTime;
    const buffer = await this.clip(name).catch(() => undefined);
    if (!buffer || this.at.currentTime - asked > 0.8) return; // too late to answer the touch
    const source = new AudioBufferSourceNode(this.at, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.at, { gain: volume })).connect(new StereoPannerNode(this.at, { pan })).connect(this.out!);
    source.start(Math.max(asked + delay, this.at.currentTime));
  }

  /** Strike a pot. Its clay chooses the recording and its size the note. */
  ring(pot: Pot, volume = 0.75, pan = 0, delay = 0) {
    const { name, rate } = voice(pot);
    void this.play(name, volume, { rate, pan, delay });
    this.onRing(pot);
  }

  /** The sound for a video: one pot struck at each of `times`. */
  async mix(pot: Pot, times: readonly number[], seconds: number): Promise<AudioBuffer> {
    const at = new OfflineAudioContext(2, seconds * 48000, 48000);
    const { name, rate } = voice(pot);
    const buffer = await this.clip(name);
    const out = new GainNode(at, { gain: 0.8 });
    furnish(at, out);
    for (const time of times) {
      const source = new AudioBufferSourceNode(at, { buffer, playbackRate: rate });
      source.connect(out);
      source.start(time);
    }
    return at.startRendering();
  }
}
