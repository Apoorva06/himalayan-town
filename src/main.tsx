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
// Developer-only House of Fortune preview (/?venue=fortune on the dev server); dropped from the production build.
const FortunePreview = import.meta.env.DEV && params.get('venue') === 'fortune' ? lazy(() => import('./dev/FortunePreview.tsx')) : null
// Developer-only artisan-street shops preview (/?venue=shops on the dev server); dropped from the production build.
const ShopsPreview = import.meta.env.DEV && params.get('venue') === 'shops' ? lazy(() => import('./dev/ShopsPreview.tsx')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Playground ? <Suspense fallback={null}><Playground /></Suspense> : FortunePreview ? <Suspense fallback={null}><FortunePreview /></Suspense> : ShopsPreview ? <Suspense fallback={null}><ShopsPreview /></Suspense> : <App />}
  </StrictMode>,
)
