import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), animReview()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignored relative to this project's root:
  // a plain '**/.claude/**' also matches every file of a server started inside a worktree. review.json is rewritten by
  // the endpoint above, so it is not watched (no reload on each mark).
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) || file.endsWith(path.join('anim', 'review.json')) } },
})
