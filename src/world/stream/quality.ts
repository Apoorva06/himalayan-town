/**
 * Device-adaptive quality for the stream's reflections (pure, unit-tested). Chosen from what the device can do, never from
 * the browser's name: the WebGL renderer string and limits, mobile vs desktop, and a short measured FPS probe.
 *
 * low  = cube-map environment baked once per stream section (sky, blossom, cafe lights); the still pool may also get a tiny
 *        real reflection when the probe shows headroom.
 * high = real-time planar reflection on the still spring pool and the calm reach by the bridge (reduced resolution), so you
 *        can see your own reflection; flowing water keeps the cheap reflection.
 */
export type Tier = 'low' | 'high';
export type TierChoice = Tier | 'auto';

export interface DeviceInfo {
  /** UNMASKED_RENDERER_WEBGL when available, else RENDERER */
  renderer: string;
  maxTextureSize: number;
  /** true for phones and tablets (pointer: coarse and a small screen, or a mobile user-agent hint) */
  mobile: boolean;
  /** median frames per second over the probe (Infinity if not measured) */
  fps: number;
  deviceMemoryGb?: number;
}

export type GpuClass = 'weak' | 'mid' | 'strong';

const WEAK = /swiftshader|llvmpipe|software|basic render|mali-[gt]?\d{1,2}\b|mali-4|adreno[^0-9]*[2-5]\d{2}\b|powervr|intel.*(hd|uhd) graphics( \d{3})?\b|gma/i;
const STRONG = /rtx|gtx ?1[0-9]{3}|gtx ?9[0-9]{2}|radeon (rx|pro)|apple m[1-9]|apple gpu|iris\(r\) xe|iris xe|arc\(tm\)|arc a[0-9]|adreno[^0-9]*7[0-9]{2}|mali-g7[0-9]|mali-g6[1-9]0/i;

export function gpuClass(info: Pick<DeviceInfo, 'renderer' | 'maxTextureSize'>): GpuClass {
  if (WEAK.test(info.renderer) || info.maxTextureSize < 4096) return 'weak';
  if (STRONG.test(info.renderer) && info.maxTextureSize >= 8192) return 'strong';
  return 'mid';
}

export interface TierResult { tier: Tier; gpu: GpuClass; poolMirrorOnLow: boolean; reasons: string[] }

/** FPS the probe must reach for each decision (the probe runs the stream scene with the cheap reflection). */
export const FPS = { high: 50, midHigh: 57, poolMirror: 45, floor: 30 } as const;

export function chooseTier(info: DeviceInfo, choice: TierChoice = 'auto'): TierResult {
  const gpu = gpuClass(info);
  const reasons: string[] = [`GPU class ${gpu} (${info.renderer || 'unknown renderer'}, max texture ${info.maxTextureSize})`];
  const poolMirrorOnLow = info.fps >= FPS.poolMirror;
  if (choice !== 'auto') {
    reasons.push(`manual override: ${choice}`);
    return { tier: choice, gpu, poolMirrorOnLow, reasons };
  }
  let tier: Tier = 'low';
  if (info.mobile) reasons.push('mobile device: low');
  else if (info.deviceMemoryGb !== undefined && info.deviceMemoryGb < 4) reasons.push(`device memory ${info.deviceMemoryGb} GB: low`);
  else if (gpu === 'weak') reasons.push('weak GPU: low');
  else if (gpu === 'strong' && info.fps >= FPS.high) { tier = 'high'; reasons.push(`strong GPU and ${info.fps.toFixed(0)} fps: high`); }
  else if (gpu === 'mid' && info.fps >= FPS.midHigh) { tier = 'high'; reasons.push(`mid GPU with ${info.fps.toFixed(0)} fps headroom: high`); }
  else reasons.push(`${info.fps.toFixed(0)} fps is below the bar for real-time reflection: low`);
  reasons.push(poolMirrorOnLow ? 'pool mirror allowed on low (fps headroom)' : 'pool mirror off on low (fps too low)');
  return { tier, gpu, poolMirrorOnLow, reasons };
}

/** Median of frame-rate readings (robust against one hitch). */
export function medianFps(frameMs: number[]): number {
  const v = frameMs.filter((x) => x > 0 && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return Infinity;
  const m = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return 1000 / m;
}

/** Map the town's existing quality setting onto the stream tier choice: medium means "detect". */
export const tierFromSetting = (q: 'low' | 'medium' | 'high'): TierChoice => (q === 'medium' ? 'auto' : q);
