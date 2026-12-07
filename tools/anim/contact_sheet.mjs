// Joins screenshots into one contact sheet (sharp, a dev dependency of gltf-transform): node contact_sheet.mjs out.png a.png b.png ...
import sharp from 'sharp'
const [out, ...files] = process.argv.slice(2)
const w = 340, cols = Math.min(4, files.length)
const tiles = await Promise.all(files.map((f) => sharp(f).resize({ width: w }).png().toBuffer({ resolveWithObject: true })))
const h = tiles[0].info.height, rows = Math.ceil(files.length / cols)
await sharp({ create: { width: w * cols, height: h * rows, channels: 3, background: '#000' } })
  .composite(tiles.map((t, i) => ({ input: t.data, left: (i % cols) * w, top: Math.floor(i / cols) * h }))).png().toFile(out)
