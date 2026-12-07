// mean brightness of a region across frames: node _diff.mjs x y w h frame0.png frame1.png ...
import sharp from 'sharp'
const [x, y, w, h, ...files] = process.argv.slice(2)
const out = []
for (const f of files) { const { data } = await sharp(f).extract({ left: +x, top: +y, width: +w, height: +h }).greyscale().raw().toBuffer({ resolveWithObject: true }); out.push(data.reduce((s, v) => s + v, 0) / data.length) }
console.log(out.map((v) => v.toFixed(1)).join(' '), ' range', (Math.max(...out) - Math.min(...out)).toFixed(1))
