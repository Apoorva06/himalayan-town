// Separate build for the temple preview, so the town app and its production build stay untouched.
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: here('.'),
  publicDir: here('../../public'), // the town's assets: fonts, prop models, textures
  plugins: [react()],
  server: { port: 5211 },
  build: { outDir: here('./dist'), emptyOutDir: true, chunkSizeWarningLimit: 3000 },
})
