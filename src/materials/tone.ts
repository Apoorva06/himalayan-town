/**
 * The renderer's ACES filmic tone mapping (three.js ACESFilmicToneMapping, exposure 1), in plain TypeScript, so tests can
 * check what an emissive colour looks like on screen. Bright emissives desaturate towards white under this curve: the
 * reason the kit's window glow (#ffb648 x 2.2) rendered cream instead of amber.
 */
import { srgbToLinear } from './rules';

const IN = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const mul = (m: number[][], v: number[]) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

export function acesFilmic(linear: [number, number, number], exposure = 1): [number, number, number] {
  const v = mul(IN, linear.map((x) => (x * exposure) / 0.6)).map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  return mul(OUT, v).map((x) => Math.min(1, Math.max(0, x))) as [number, number, number];
}

const encode = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** On-screen hue (degrees), saturation and value (HSV, 0..1) of an emissive colour x intensity after tone mapping. */
export function screenColour(hex: string, intensity: number): { h: number; s: number; v: number } {
  const [r, g, b] = acesFilmic(srgbToLinear(hex).map((x) => x * intensity) as [number, number, number]).map(encode);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max > 0 ? d / max : 0, v: max };
}
