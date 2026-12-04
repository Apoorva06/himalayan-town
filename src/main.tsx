import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
const Playground = import.meta.env.DEV && new URLSearchParams(window.location.search).has('playground')
  ? lazy(() => import('./playground/Playground.tsx'))
  : null
// Developer-only Animation Playground (/?anim=1 on the dev server), dropped from production builds the same way.
// /?anim=gallery opens the Animation Preview Gallery instead.
const animParam = new URLSearchParams(window.location.search).get('anim')
const AnimPlayground = import.meta.env.DEV && animParam !== null
  ? lazy(() => (animParam === 'gallery' ? import('./anim/gallery/Gallery.tsx') : import('./anim/playground/AnimPlayground.tsx')))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {AnimPlayground ? <Suspense fallback={null}><AnimPlayground /></Suspense>
      : Playground ? <Suspense fallback={null}><Playground /></Suspense> : <App />}
  </StrictMode>,
)
