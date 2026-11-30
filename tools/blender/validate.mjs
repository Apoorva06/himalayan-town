// Runs the official Khronos glTF validator on GLB files. Fails on any error.
//   node tools/blender/validate.mjs file.glb [more.glb]
import fs from 'node:fs'
import validator from 'gltf-validator'

const files = process.argv.slice(2)
if (!files.length) {
  console.error('usage: node tools/blender/validate.mjs <file.glb> ...')
  process.exit(2)
}
let failed = false
for (const file of files) {
  try {
    const { issues } = await validator.validateBytes(new Uint8Array(fs.readFileSync(file)))
    console.log(`${file}: ${issues.numErrors} errors, ${issues.numWarnings} warnings, ${issues.numInfos} notes`)
    for (const m of issues.messages.filter((i) => i.severity < 2)) console.log(`  ${m.code} ${m.pointer ?? ''} ${m.message}`)
    if (issues.numErrors > 0) failed = true
  } catch (error) {
    console.log(`${file}: could not validate: ${error.message ?? error}`)
    failed = true
  }
}
process.exit(failed ? 1 : 0)
