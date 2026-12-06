import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import os from 'node:os'
import { defineConfig, type Plugin } from 'vite'
import { layoutErrors } from './src/world/town/layout.ts'

const root = path.dirname(fileURLToPath(import.meta.url))

const TOWN_FILE = path.join(root, 'src', 'world', 'config', 'townBuildings.json')

/**
 * Dev server only: the placement tool's Save (?town=new&edit=1) posts the building list here and it is written to
 * src/world/config/townBuildings.json after validation. Not part of any build (apply: 'serve').
 */
function townSave(): Plugin {
  let justSaved = 0
  return {
    name: 'town-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__town/save', (req, res) => {
        const reply = (status: number, body: object) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)) }
        if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST only' })
        let text = ''
        req.on('data', (c) => { text += c })
        req.on('end', () => {
          try {
            const data = JSON.parse(text)
            const errors = layoutErrors(data)
            if (errors.length) return reply(400, { ok: false, error: errors.join('; ') })
            justSaved = Date.now()
            writeFileSync(TOWN_FILE, text.endsWith('\n') ? text : `${text}\n`, 'utf-8')
            reply(200, { ok: true, file: 'src/world/config/townBuildings.json' })
          } catch (e) { reply(400, { ok: false, error: (e as Error).message }) }
        })
      })
    },
    // the page that saved already shows these positions: no reload (it would lose the undo history)
    handleHotUpdate(ctx) { if (ctx.file === TOWN_FILE.split(path.sep).join('/') && Date.now() - justSaved < 3000) return [] },
  }
}

const SHOPS_REVIEW = path.join(root, 'docs', 'shops', 'review.json')

/** Dev server only: the shops preview's Approve / Replace / Reject (?venue=shops) is written to docs/shops/review.json. */
function shopsReview(): Plugin {
  return {
    name: 'shops-review',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__shops/review', (req, res) => {
        const reply = (status: number, body: object) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)) }
        if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST only' })
        let text = ''
        req.on('data', (c) => { text += c })
        req.on('end', () => {
          try {
            const data = JSON.parse(text)
            if (typeof data !== 'object' || !data.shops) return reply(400, { ok: false, error: 'no shops' })
            mkdirSync(path.dirname(SHOPS_REVIEW), { recursive: true })
            writeFileSync(SHOPS_REVIEW, `${JSON.stringify(data, null, 2)}
`, 'utf-8')
            reply(200, { ok: true, file: 'docs/shops/review.json' })
          } catch (e) { reply(400, { ok: false, error: (e as Error).message }) }
        })
      })
    },
  }
}

/**
 * Dev server only (W01 terrain): the placement tool's "Rebuild terrain" posts the buildings shown and the terrain generator
 * (tools/terrain/build_terrain.py) runs on them, so moved buildings get their pads, banks and walls; the page then reloads
 * the terrain. Placement data in, terrain out. Not part of any build (apply: 'serve').
 */
function terrainRebuild(): Plugin {
  return {
    name: 'terrain-rebuild',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__terrain/rebuild', (req, res) => {
        const reply = (status: number, body: object) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)) }
        if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST only' })
        let text = ''
        req.on('data', (c) => { text += c })
        req.on('end', () => {
          try {
            const tmp = path.join(os.tmpdir(), `terrain-buildings-${Date.now()}.json`)
            const body = JSON.parse(text)
            const terrain = body.terrain === 'B' ? 'B' : 'A'
            writeFileSync(tmp, JSON.stringify({ buildings: body.buildings }), 'utf-8')
            const started = Date.now()
            execFile('python', [path.join(root, 'tools', 'terrain', 'build_terrain.py'), '--variant', 'suggested', '--terrain', terrain, '--buildings', tmp], { cwd: root, timeout: 600000 }, (err, stdout, stderr) => {
              if (err) return reply(500, { ok: false, error: String(stderr || err.message).slice(-2000) })
              reply(200, { ok: true, seconds: Math.round((Date.now() - started) / 1000), log: stdout.slice(-1500) })
            })
          } catch (e) { reply(400, { ok: false, error: (e as Error).message }) }
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), townSave(), shopsReview(), terrainRebuild()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignore them relative to this project's
  // root: a plain '**/.claude/**' also matched every file of a server started inside a worktree, so it never saw edits.
  // assets-src (git-ignored models and textures, rewritten by the Blender and compression tools) is only served, never
  // imported, so it is not watched either: its large files being rewritten made the watcher fail with EBUSY.
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) } },
})
