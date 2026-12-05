import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only pages. The DEV condition lets the production build drop them (and Leva with them) completely.
const params = new URLSearchParams(window.location.search)
// ML1: &gallery=1 opens the shared material library's gallery instead of the house playground.
// Vegetation library: /?vegetation=1 opens the separate vegetation playground (dev-only, lazy-loaded).
const Playground = import.meta.env.DEV && params.has('vegetation')
  ? lazy(() => import('./playground/vegetation/VegetationPlayground.tsx'))
  : import.meta.env.DEV && params.has('playground')
    ? lazy(() => (params.has('gallery') ? import('./playground/gallery/Gallery.tsx') : import('./playground/Playground.tsx')))
    : null
// Animation Playground (/?anim=1), Animation Preview Gallery (/?anim=gallery), Character Gallery (/?anim=characters).
const animParam = params.get('anim')
const AnimPlayground = import.meta.env.DEV && animParam !== null
  ? lazy(() => (animParam === 'gallery' ? import('./anim/gallery/Gallery.tsx')
    : animParam === 'characters' ? import('./characters/gallery/CharacterGallery.tsx')
      : import('./anim/playground/AnimPlayground.tsx')))
  : null
// Developer-only House of Fortune preview (/?venue=fortune on the dev server); dropped from the production build.
const FortunePreview = import.meta.env.DEV && params.get('venue') === 'fortune' ? lazy(() => import('./dev/FortunePreview.tsx')) : null
// Developer-only wishing ritual proof of concept (/?ritual=1 on the dev server), dropped from production builds.
const Ritual = import.meta.env.DEV && params.has('ritual') ? lazy(() => import('./ritual/RitualPage.tsx')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {AnimPlayground ? <Suspense fallback={null}><AnimPlayground /></Suspense>
      : Ritual ? <Suspense fallback={null}><Ritual /></Suspense>
      : Playground ? <Suspense fallback={null}><Playground /></Suspense>
      : FortunePreview ? <Suspense fallback={null}><FortunePreview /></Suspense> : <App />}
  </StrictMode>,
)
