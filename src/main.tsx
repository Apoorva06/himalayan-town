import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
// ML1: &gallery=1 opens the shared material library's gallery instead of the house playground.
const params = new URLSearchParams(window.location.search)
// Vegetation library: /?vegetation=1 opens the separate vegetation playground (dev-only, lazy-loaded).
const Playground = import.meta.env.DEV && params.has('vegetation')
  ? lazy(() => import('./playground/vegetation/VegetationPlayground.tsx'))
  : import.meta.env.DEV && params.has('playground')
    ? lazy(() => (params.has('gallery') ? import('./playground/gallery/Gallery.tsx') : import('./playground/Playground.tsx')))
    : null
// Developer-only venue previews (/?venue=fortune, /?venue=garden on the dev server); dropped from the production build.
const venue = params.get('venue')
const VenuePreview = !import.meta.env.DEV ? null
  : venue === 'fortune' ? lazy(() => import('./dev/FortunePreview.tsx'))
  : venue === 'garden' ? lazy(() => import('./dev/GardenPreview.tsx'))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Playground ? <Suspense fallback={null}><Playground /></Suspense> : VenuePreview ? <Suspense fallback={null}><VenuePreview /></Suspense> : <App />}
  </StrictMode>,
)
