import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const MP_PROXY = { target: 'http://localhost:2567', ws: true, rewrite: (p: string) => p.replace(/^\/mp/, '') }

export default defineConfig({
  plugins: [react()],
  // other agents' working copies (git worktrees) live under .claude/worktrees
  // /mp is forwarded to the multiplayer room server (S01), so one address serves both
  // (also through a tunnel). Start the room server with `npm run mp:server`.
  // allowedHosts: a free Cloudflare quick tunnel (*.trycloudflare.com) lets a remote friend join a test
  server: { watch: { ignored: ['**/.claude/**'] }, proxy: { '/mp': MP_PROXY }, allowedHosts: ['.trycloudflare.com'] },
  preview: { proxy: { '/mp': MP_PROXY }, allowedHosts: ['.trycloudflare.com'] },
})
