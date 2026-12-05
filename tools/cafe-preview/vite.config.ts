// Isolated preview of the International café's new interior (the travellers' sitting room), so the town app and its
// production build stay untouched until the design is approved.
//     npx vite --config tools/cafe-preview/vite.config.ts            then open http://localhost:5230/
// Set VITE_BUILD_ID (e.g. "main@868076a") when starting it, to show which code is being reviewed.
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: here('.'),
  publicDir: here('../../public'), // the town's assets: shared library models and textures, the café shell
  plugins: [react()],
  server: { port: 5230, strictPort: true },
  preview: { port: 5231, strictPort: true },
  build: { outDir: here('./dist'), emptyOutDir: true, chunkSizeWarningLimit: 3000 },
})
