import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // other agents' working copies (git worktrees) live under .claude/worktrees
  server: { watch: { ignored: ['**/.claude/**'] } },
})
