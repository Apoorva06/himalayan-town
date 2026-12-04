import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), soundReview()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignore them relative to this project's
  // root: a plain '**/.claude/**' also matched every file of a server started inside a worktree, so it never saw edits.
  // assets-src (git-ignored models and textures, rewritten by the Blender and compression tools) is only served, never
  // imported, so it is not watched either: its large files being rewritten made the watcher fail with EBUSY.
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) } },
})
