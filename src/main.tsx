import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
const Playground = import.meta.env.DEV && new URLSearchParams(window.location.search).has('playground')
  ? lazy(() => import('./playground/Playground.tsx'))
  : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Playground ? <Suspense fallback={null}><Playground /></Suspense> : <App />}
  </StrictMode>,
)
