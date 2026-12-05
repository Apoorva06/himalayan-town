import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { writeFileSync } from 'node:fs'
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
export default defineConfig({
  plugins: [react(), townSave(), gardenReview()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignore them relative to this project's
  // root: a plain '**/.claude/**' also matched every file of a server started inside a worktree, so it never saw edits.
  // assets-src (git-ignored models and textures, rewritten by the Blender and compression tools) is only served, never
  // imported, so it is not watched either: its large files being rewritten made the watcher fail with EBUSY.
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) } },
})
