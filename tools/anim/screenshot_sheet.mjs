// Labelled contact sheet of town screenshots, cropped to the visitor: node tools/anim/screenshot_sheet.mjs out.png dir name1 name2 ...
import sharp from 'sharp'
const [out, dir, ...names] = process.argv.slice(2)
const W = 400, H = 420, cols = Math.min(5, names.length)
const tiles = await Promise.all(names.map(async (n, i) => {
  const img = await sharp(`${dir}/${n}.jpg`).extract({ left: 390, top: 100, width: 500, height: 525 }).resize(W, H).png().toBuffer()
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="26"><rect width="100%" height="100%" fill="#000" opacity="0.65"/><text x="8" y="18" fill="#fff" font-family="Arial" font-size="15">${n}</text></svg>`)
  const left = (i % cols) * W, top = Math.floor(i / cols) * H
  return [{ input: img, left, top }, { input: label, left, top }]
}))
await sharp({ create: { width: W * cols, height: H * Math.ceil(names.length / cols), channels: 3, background: '#000' } }).composite(tiles.flat()).png({ palette: true }).toFile(out)
