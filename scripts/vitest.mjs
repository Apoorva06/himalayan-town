// Starts Vitest from a path with an uppercase drive letter. On Windows, a lowercase
// drive (c:\ vs C:\) makes Vitest load its runtime twice and every test file fails
// with "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from 'node:child_process'

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase())
const { status } = spawnSync('npx', ['vitest', 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit', shell: true })
process.exit(status ?? 1)
