import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
// ML1: &gallery=1 opens the shared material library's gallery instead of the house playground.
const params = new URLSearchParams(window.location.search)
// W08.1: /?stream=1 opens the shared stream playground (dev only, lazy, absent from production builds like the others).
const Playground = import.meta.env.DEV && params.has('stream')
  ? lazy(() => import('./playground/stream/StreamPlayground.tsx'))
  : import.meta.env.DEV && params.has('playground')
    ? lazy(() => (params.has('gallery') ? import('./playground/gallery/Gallery.tsx') : import('./playground/Playground.tsx')))
    : null
// Developer-only House of Fortune preview (/?venue=fortune on the dev server); dropped from the production build.
const FortunePreview = import.meta.env.DEV && params.get('venue') === 'fortune' ? lazy(() => import('./dev/FortunePreview.tsx')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Playground ? <Suspense fallback={null}><Playground /></Suspense> : FortunePreview ? <Suspense fallback={null}><FortunePreview /></Suspense> : <App />}
  </StrictMode>,
)
