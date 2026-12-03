import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // other agents' working copies (git worktrees) live under .claude/worktrees. Ignore them relative to this project's
  // root: a plain '**/.claude/**' also matched every file of a server started inside a worktree, so it never saw edits.
  // assets-src (git-ignored models and textures, rewritten by the Blender and compression tools) is only served, never
  // imported, so it is not watched either: its large files being rewritten made the watcher fail with EBUSY.
  server: { watch: { ignored: (file: string) => ['.claude', 'assets-src'].includes(path.relative(root, file).split(path.sep)[0]) } },
})
