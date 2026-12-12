/**
 * Stream sound: 4 CC0 loops (public/assets/audio/stream), each placed at a point on the stream, crossfaded by distance
 * (soundMix.ts) and panned by bearing. Web Audio only starts after a user gesture (browser rule), so nothing loads or plays
 * until start() is called from a click or key press. The loop seam is hidden with an equal-power crossfade of the ends.
 */
import type { StreamConfig } from '../config/stream';
import { approach, streamMix, type Listener, type Source } from './soundMix';
import { sampleAtU, type Sample } from './spline';

const CROSSFADE_S = 1.2;

/** Fold the last CROSSFADE_S seconds into the start so the buffer loops without a click. */
function seamless(ctx: BaseAudioContext, buf: AudioBuffer): AudioBuffer {
  const fade = Math.min(Math.floor(CROSSFADE_S * buf.sampleRate), Math.floor(buf.length / 3));
  const out = ctx.createBuffer(buf.numberOfChannels, buf.length - fade, buf.sampleRate);
  const [fadeIn, fadeOut] = fadeCurves(fade);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const src = buf.getChannelData(ch), dst = out.getChannelData(ch);
    dst.set(src.subarray(0, buf.length - fade));
    const tail = buf.length - fade;
    for (let i = 0; i < fade; i++) dst[i] = src[i] * fadeIn[i] + src[tail + i] * fadeOut[i];
  }
  return out;
}

/**
 * The equal-power crossfade's two curves for a fade length, computed once and shared by every channel and loop (stutter
 * pass, 11 Dec 2026: the per-sample sine and cosine of every loop held the main thread for ~60 ms, ~240 ms on a slow
 * phone, right as the first walk started). Same values as before (Math.sin and Math.cos of the same arguments).
 */
const curves = new Map<number, [Float64Array, Float64Array]>();
/** Each loop is prepared in its own task (decodes finishing together no longer add up into one long main-thread stall). */
const nextTask = () => new Promise<void>((r) => setTimeout(r, 0));
function fadeCurves(fade: number): [Float64Array, Float64Array] {
  let c = curves.get(fade);
  if (!c) {
    const a = new Float64Array(fade), b = new Float64Array(fade);
    for (let i = 0; i < fade; i++) { const t = i / fade; a[i] = Math.sin(t * Math.PI / 2); b[i] = Math.cos(t * Math.PI / 2); }
    curves.set(fade, (c = [a, b]));
  }
  return c;
}

export class StreamAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: { gain: GainNode; pan: StereoPannerNode; current: number }[] = [];
  private sources: Source[];
  private files: string[];
  private enabled = false;
  volume = 0.8;
  readonly status = { started: false, loaded: 0, failed: 0, bytes: 0 };

  private assetRoot: string;

  constructor(cfg: StreamConfig, samples: Sample[], assetRoot = `${import.meta.env.BASE_URL}assets/`) {
    this.assetRoot = assetRoot;
    this.sources = cfg.sounds.map((s) => { const p = sampleAtU(samples, s.u); return { x: p.x, z: p.z, radius: s.radius, gain: s.gain }; });
    this.files = cfg.sounds.map((s) => s.file);
  }

  /** Call from a user gesture. Loads each distinct file once. */
  async start(): Promise<void> {
    if (this.ctx) { await this.ctx.resume(); this.enabled = true; return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);
    this.enabled = true;
    this.status.started = true;
    const buffers = new Map<string, Promise<AudioBuffer | null>>();
    const load = (file: string) => {
      if (!buffers.has(file)) {
        buffers.set(file, fetch(this.assetRoot + file).then((r) => r.arrayBuffer()).then((data) => {
          this.status.bytes += data.byteLength;
          return ctx.decodeAudioData(data);
        }).then((b) => { this.status.loaded += 1; return nextTask().then(() => seamless(ctx, b)); }).catch(() => { this.status.failed += 1; return null; }));
      }
      return buffers.get(file)!;
    };
    this.voices = this.files.map(() => {
      const gain = ctx.createGain(); gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      gain.connect(pan).connect(this.master!);
      return { gain, pan, current: 0 };
    });
    await Promise.all(this.files.map(async (file, i) => {
      const buf = await load(file);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.voices[i].gain);
      // stagger the shared murmur loop so two copies never phase together
      src.start(0, (i * 3.7) % buf.duration);
    }));
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!this.ctx) return;
    if (on) void this.ctx.resume(); else void this.ctx.suspend();
  }

  setVolume(v: number): void { this.volume = v; if (this.master) this.master.gain.value = v; }

  /** Per frame: listener position (x, z) and facing yaw. */
  update(listener: Listener, dt: number): void {
    if (!this.ctx || !this.enabled) return;
    const mix = streamMix(listener, this.sources);
    mix.forEach((m, i) => {
      const v = this.voices[i];
      if (!v) return;
      v.current = approach(v.current, m.gain, dt);
      v.gain.gain.value = v.current;
      v.pan.pan.value = m.pan;
    });
  }

  gains(): number[] { return this.voices.map((v) => v.current); }

  dispose(): void { void this.ctx?.close(); this.ctx = null; }
}
