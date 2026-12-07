// Separate preview page for exported venues, so the town app and its production build stay untouched.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const library = here('../../public/assets') // the town-wide shared library: loaded by path, never copied
const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.json': 'application/json' }

// serve /assets/... from public/assets (the venue folder stays the page's own public dir)
const sharedLibrary = {
  name: 'shared-library',
  configureServer(server) {
    server.middlewares.use('/assets', (req, res, next) => {
      const file = normalize(join(library, decodeURIComponent(req.url.split('?')[0])))
      if (!file.startsWith(library) || !existsSync(file) || !statSync(file).isFile()) return next()
      res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
      createReadStream(file).pipe(res)
    })
  },
}

export default defineConfig({
  root: here('.'),
  publicDir: here('../../assets-src/venues'), // exported GLB files (not in git)
  server: { port: 5199 },
  plugins: [sharedLibrary],
  build: { outDir: here('../../assets-src/venue-preview-dist'), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
})
