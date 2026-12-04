import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
// ML1: &gallery=1 opens the shared material library's gallery instead of the house playground.
const params = new URLSearchParams(window.location.search)
const Playground = import.meta.env.DEV && params.has('playground')
  ? lazy(() => (params.has('gallery') ? import('./playground/gallery/Gallery.tsx') : import('./playground/Playground.tsx')))
  : null

// Developer-only sound library gallery (/?sound=1): listen, mix venues, walk the example zones, mark Approved/Replace/Reject.
const SoundGallery = import.meta.env.DEV && params.has('sound') ? lazy(() => import('./playground/sound/SoundGallery.tsx')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {SoundGallery ? <Suspense fallback={null}><SoundGallery /></Suspense>
      : Playground ? <Suspense fallback={null}><Playground /></Suspense> : <App />}
  </StrictMode>,
)
