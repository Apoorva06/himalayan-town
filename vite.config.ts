import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import fs, { mkdirSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import os from 'node:os'
import { defineConfig, type Plugin } from 'vite'
import { layoutErrors } from './src/world/town/layout.ts'
import { reviewErrors } from './src/world/places/whisperingGarden/review.ts'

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

// Dev-only endpoint for the animation playground (?anim=1): GET/POST /__anim-review reads/writes src/anim/review.json,
// the user's Approve / Replace / Reject marks. Never part of a production build (apply: 'serve').
function animReview(): Plugin {
  const file = path.join(root, 'src', 'anim', 'review.json')
  return {
    name: 'anim-review',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__anim-review', (req, res) => {
        if (req.method === 'POST') {
          let body = ''
          req.on('data', (c) => { body += c })
          req.on('end', () => {
            try {
              const data = JSON.parse(body)
              if (typeof data !== 'object' || data === null || typeof data.animations !== 'object') throw new Error('shape')
              fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
              res.statusCode = 204
            } catch { res.statusCode = 400 }
            res.end()
          })
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.end(fs.existsSync(file) ? fs.readFileSync(file) : '{"animations":{}}')
      })
    },
  }
}

// Dev-only endpoint for the sound gallery (?sound=1): GET/POST /__sound-review reads/writes src/audio/review.json,
// the user's Approved / Replace / Reject marks. Never part of a production build (apply: 'serve').
function soundReview(): Plugin {
  const file = path.join(root, 'src', 'audio', 'review.json')
  return {
    name: 'sound-review',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__sound-review', (req, res) => {
        if (req.method === 'POST') {
          let body = ''
          req.on('data', (c) => { body += c })
          req.on('end', () => {
            try {
              const data = JSON.parse(body)
              fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
              res.statusCode = 204
            } catch { res.statusCode = 400 }
            res.end()
          })
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.end(fs.existsSync(file) ? fs.readFileSync(file) : '{"sounds":{}}')
      })
    },
  }
}

const GARDEN_REVIEW = path.join(root, 'src', 'world', 'config', 'whisperingGardenReview.json')

/** Dev server only: the Whispering Garden preview's Approve / Replace / Reject verdicts (?venue=garden). */
function gardenReview(): Plugin {
  return {
    name: 'garden-review',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__garden/review', (req, res) => {
        const reply = (status: number, body: object) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)) }
        if (req.method !== 'POST') return reply(405, { ok: false, error: 'POST only' })
        let text = ''
        req.on('data', (c) => { text += c })
        req.on('end', () => {
          try {
            const data = JSON.parse(text)
            const errors = reviewErrors(data)
            if (errors.length) return reply(400, { ok: false, error: errors.join('; ') })
            writeFileSync(GARDEN_REVIEW, `${JSON.stringify(data, null, 2)}
`, 'utf-8')
            reply(200, { ok: true, file: 'src/world/config/whisperingGardenReview.json' })
          } catch (e) { reply(400, { ok: false, error: (e as Error).message }) }
        })
      })
    },
    handleHotUpdate(ctx) { if (ctx.file === GARDEN_REVIEW.split(path.sep).join('/')) return [] },
  }
}

// https://vite.dev/config/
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
  plugins: [react(), townSave(), shopsReview(), animReview(), soundReview(), gardenReview(), terrainRebuild()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignore them relative to this project's
  // root: a plain '**/.claude/**' also matched every file of a server started inside a worktree, so it never saw edits.
  // assets-src (git-ignored models and textures, rewritten by the Blender and compression tools) is only served, never
  // imported, so it is not watched either: its large files being rewritten made the watcher fail with EBUSY.
  // src/anim/review.json is rewritten by the animation review endpoint, so it is not watched (no reload on each mark).
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) || file.endsWith(path.join('anim', 'review.json')) || file.endsWith(path.join('audio', 'review.json')) } },
})
