import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'
import { useSettings } from './app/settings/store'

// Developer-only Material Playground (/?playground=1 on the dev server). The DEV condition lets the
// production build drop it, and Leva with it, completely.
// ML1: &gallery=1 opens the shared material library's gallery instead of the house playground.
const params = new URLSearchParams(window.location.search)
// W08.1: /?stream=1 opens the shared stream playground (dev only, lazy, absent from production builds like the others).
// Vegetation library: /?vegetation=1 opens the separate vegetation playground (dev-only, lazy-loaded).
const Playground = import.meta.env.DEV && params.has('stream')
  ? lazy(() => import('./playground/stream/StreamPlayground.tsx'))
  : import.meta.env.DEV && params.has('vegetation')
  ? lazy(() => import('./playground/vegetation/VegetationPlayground.tsx'))
  : import.meta.env.DEV && params.has('playground')
    ? lazy(() => (params.has('gallery') ? import('./playground/gallery/Gallery.tsx') : import('./playground/Playground.tsx')))
    : null
// Developer-only House of Fortune preview (/?venue=fortune on the dev server); dropped from the production build.
const FortunePreview = import.meta.env.DEV && params.get('venue') === 'fortune' ? lazy(() => import('./dev/FortunePreview.tsx')) : null
// Developer-only Whispering Garden preview (/?venue=garden on the dev server); dropped from the production build.
const GardenPreview = import.meta.env.DEV && params.get('venue') === 'garden' ? lazy(() => import('./dev/GardenPreview.tsx')) : null
// Developer-only wishing ritual proof of concept (/?ritual=1 on the dev server), dropped from production builds.
const Ritual = import.meta.env.DEV && params.has('ritual') ? lazy(() => import('./ritual/RitualPage.tsx')) : null
// Developer-only square-trees preview (/?tree=1): the Christmas fir and the wishing cherry; dropped from production builds.
const Tree = import.meta.env.DEV && params.has('tree') ? lazy(() => import('./playground/xmasTree/XmasTreePage.tsx')) : null
// Developer-only artisan-street shops preview (/?venue=shops on the dev server); dropped from the production build.
const ShopsPreview = import.meta.env.DEV && params.get('venue') === 'shops' ? lazy(() => import('./dev/ShopsPreview.tsx')) : null

// Developer-only bonfire previews (/?bonfire=main or /?bonfire=spring on the dev server); dropped from the production build.
// (&bonfire=1 together with ?town=new is not a preview: it switches the two bonfires on inside the town.)
const BonfirePreview = import.meta.env.DEV && (params.get('bonfire') === 'main' || params.get('bonfire') === 'spring') && !params.has('town')
  ? lazy(() => import('./dev/BonfirePreview.tsx')) : null

// Developer-only Animation Playground (/?anim=1) and Animation Preview Gallery (/?anim=gallery), dropped from production
// builds the same way. (?anim=town is not a page: it switches on the town's venue animations inside ?town=new.)
const animParam = params.get('anim')
const AnimPlayground = import.meta.env.DEV && animParam !== null && animParam !== 'town'
  ? lazy(() => (animParam === 'gallery' ? import('./anim/gallery/Gallery.tsx') : import('./anim/playground/AnimPlayground.tsx')))
  : null

// Developer-only sound library gallery (/?sound=1): listen, mix venues, walk the example zones, mark Approved/Replace/Reject.
const SoundGallery = import.meta.env.DEV && params.has('sound') ? lazy(() => import('./playground/sound/SoundGallery.tsx')) : null

const usingApp = !Tree && !SoundGallery && !AnimPlayground && !Ritual && !Playground && !FortunePreview && !ShopsPreview && !GardenPreview && !BonfirePreview

// Device-capability auto-tiering (8 Dec 2026, device-optimisation pass; src/app/settings/autoTier.ts): only for the real
// town's first-ever visit (no saved settings at all -- a returning visitor's choice, auto-picked or their own, is never
// touched), and only a short, bounded wait (the detector has its own timeout) before the app's own Picture-quality
// setting -- which the Canvas reads at start -- already reflects it, rather than racing it after the first frame.
async function bootstrap() {
  // &autotier=1 forces a (re-)detection even with saved settings, for testing (scripts/diag/auto-tier.mjs)
  if (usingApp && (!localStorage.getItem('himalayan-town-settings') || params.get('autotier') === '1')) {
    try {
      const { detectTier } = await import('./app/settings/autoTier');
      const d = await detectTier();
      useSettings.getState().set({ quality: d.tier, qualityAuto: true });
      if (params.has('test') || import.meta.env.DEV) console.log('[autoTier]', d);
      if (params.has('test')) (window as unknown as { __autoTier?: unknown }).__autoTier = d;
    } catch { /* keep the app default (medium) */ }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {Tree ? <Suspense fallback={null}><Tree /></Suspense>
        : SoundGallery ? <Suspense fallback={null}><SoundGallery /></Suspense>
        : AnimPlayground ? <Suspense fallback={null}><AnimPlayground /></Suspense>
        : Ritual ? <Suspense fallback={null}><Ritual /></Suspense>
        : Playground ? <Suspense fallback={null}><Playground /></Suspense>
        : FortunePreview ? <Suspense fallback={null}><FortunePreview /></Suspense>
        : ShopsPreview ? <Suspense fallback={null}><ShopsPreview /></Suspense>
        : GardenPreview ? <Suspense fallback={null}><GardenPreview /></Suspense>
        : BonfirePreview ? <Suspense fallback={null}><BonfirePreview /></Suspense> : <App />}
    </StrictMode>,
  )
}
bootstrap()
