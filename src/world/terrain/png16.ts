/**
 * A small PNG reader for the terrain's 16-bit heightmaps (pure; the zlib step is passed in: the browser's
 * DecompressionStream at runtime, node's zlib in tests). Browsers decode PNGs to 8 bits per channel through a canvas,
 * which would throw away the heights' precision, so the terrain reads its own.
 */
export interface DecodedPng { width: number; height: number; channels: number; bitDepth: number; data: Uint16Array | Uint8Array }

export type Inflate = (bytes: Uint8Array) => Promise<Uint8Array> | Uint8Array;

/** zlib inflate with the browser's DecompressionStream ('deflate' = zlib-wrapped, as PNG stores it). */
export async function browserInflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

export async function decodePng(file: Uint8Array, inflate: Inflate): Promise<DecodedPng> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let pos = 8, width = 0, height = 0, bitDepth = 0, colourType = 0;
  const parts: Uint8Array[] = [];
  while (pos < file.length) {
    const len = view.getUint32(pos);
    const kind = String.fromCharCode(file[pos + 4], file[pos + 5], file[pos + 6], file[pos + 7]);
    const body = file.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') { width = view.getUint32(pos + 8); height = view.getUint32(pos + 12); bitDepth = file[pos + 16]; colourType = file[pos + 17]; }
    else if (kind === 'IDAT') parts.push(body);
    else if (kind === 'IEND') break;
    pos += 12 + len;
  }
  const channels = CHANNELS[colourType];
  if (!channels || (bitDepth !== 8 && bitDepth !== 16)) throw new Error(`unsupported PNG (type ${colourType}, ${bitDepth} bit)`);
  const joined = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { joined.set(p, o); o += p.length; }
  const raw = await inflate(joined);
  const bpp = channels * (bitDepth / 8), stride = width * bpp;
  const out = new Uint8Array(height * stride);
  for (let j = 0; j < height; j++) {
    const filter = raw[j * (stride + 1)];
    const src = j * (stride + 1) + 1, dst = j * stride, prev = dst - stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0;
      const b = j > 0 ? out[prev + i] : 0;
      const c = i >= bpp && j > 0 ? out[prev + i - bpp] : 0;
      let v = x;
      if (filter === 1) v = x + a;
      else if (filter === 2) v = x + b;
      else if (filter === 3) v = x + ((a + b) >> 1);
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[dst + i] = v & 255;
    }
  }
  if (bitDepth === 8) return { width, height, channels, bitDepth, data: out };
  const data = new Uint16Array(width * height * channels);
  for (let i = 0; i < data.length; i++) data[i] = (out[2 * i] << 8) | out[2 * i + 1];
  return { width, height, channels, bitDepth, data };
}
