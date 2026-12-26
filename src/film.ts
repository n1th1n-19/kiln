import type { Pot } from './pot';
import { Renderer, STILL } from './renderer';
import type { Sound } from './sound';

const FPS = 30;
const SECONDS = 8;
/** When the pot is struck. */
const STRIKES = [0.4, 4.4];
const ZOOM = 1.35;

export interface Film {
  file: Blob;
  type: 'mp4' | 'webm';
}

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });

/** A large picture of a fired pot. */
export async function picture(pot: Pot): Promise<Blob> {
  const canvas = canvasOf(2000, 2500);
  const renderer = new Renderer(canvas);
  try {
    renderer.draw(pot, { ...STILL, shift: 0.06 }, ZOOM);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.93));
    if (!blob) throw new Error('No picture');
    return blob;
  } finally {
    renderer.release();
  }
}

/** One full turn of a fired pot, with its ring. The end meets the beginning, so it loops. */
export async function film(pot: Pot, sound: Sound, signal: AbortSignal, onProgress: (part: number) => void): Promise<Film> {
  const { AudioBufferSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, WebMOutputFormat } = await import('mediabunny');
  const canvas = canvasOf(1080, 1080);
  const renderer = new Renderer(canvas);
  const mood = (seconds: number) => {
    const since = seconds - (STRIKES.findLast((s) => s <= seconds) ?? Infinity);
    return { ...STILL, turn: STILL.turn + (seconds / SECONDS) * Math.PI * 2, ringing: since >= 0 ? Math.exp(-since * 2.6) : 0, time: seconds };
  };
  try {
    // A slow device makes a smaller video, so that it need not wait for minutes.
    // The first drawing is always slow, so time the second.
    renderer.draw(pot, mood(0), ZOOM);
    renderer.finish();
    const began = performance.now();
    renderer.draw(pot, mood(0), ZOOM);
    renderer.finish();
    if (performance.now() - began > 90) canvas.width = canvas.height = 540;
    const size = { width: canvas.width, height: canvas.height };

    // Instagram and TikTok take MP4 with H.264 and AAC. Many browsers have no AAC of their own.
    const mp4 = await canEncodeVideo('avc', size);
    if (mp4 && !(await canEncodeAudio('aac'))) (await import('@mediabunny/aac-encoder')).registerAacEncoder();
    if (!mp4 && !(await canEncodeVideo('vp9', size))) throw new Error('This browser cannot make videos');
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target: new BufferTarget() });
    try {
      const pictures = new CanvasSource(canvas, { codec: mp4 ? 'avc' : 'vp9', bitrate: 8e6 });
      const music = new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 160e3 });
      output.addVideoTrack(pictures, { frameRate: FPS });
      output.addAudioTrack(music);
      await output.start();
      const mixed = music.add(await sound.mix(pot, STRIKES, SECONDS));
      mixed.catch(() => {}); // waited for below
      const frames = SECONDS * FPS;
      for (let k = 0; k < frames; k++) {
        signal.throwIfAborted();
        renderer.draw(pot, mood(k / FPS), ZOOM);
        await pictures.add(k / FPS, 1 / FPS);
        onProgress(k / frames);
      }
      await mixed;
      await output.finalize();
      return { file: new Blob([output.target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }), type: mp4 ? 'mp4' : 'webm' };
    } catch (error) {
      if (output.state === 'started') await output.cancel();
      throw error;
    }
  } finally {
    renderer.release();
  }
}
