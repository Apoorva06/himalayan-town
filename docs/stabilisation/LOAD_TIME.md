# Load time of the town: where it goes

7 December 2026. Measured with `scripts/diag/load-time.mjs` on the laptop GPU (Iris Xe, D3D11), headless Chromium, with a **cold** browser profile (empty HTTP cache, empty shader cache): the worst case, a first-time visitor. Link: `?town=new&layout=suggested&anim=town`. Raw data: `captures/load-time-dev.json`, `captures/load-time-prod.json`.

The user measured 19–35 s on the dev link. That was with a warm browser: the HTTP and GPU shader caches were already filled from earlier visits.

## Timeline (production build, cold)

All times are from navigation start.

| Time | What happens |
|---|---|
| 0–1.6 s | Page and scripts (16 JS files; the dev server serves 196 modules and gets there in 3.0 s) |
| 1.6–8.7 s | App start, the first scene and the shared textures. Main-thread long tasks of 1.6–1.8 s |
| 8.7 s | The town starts loading (house models, looks, venues, shops, all requested in parallel) |
| 12.6 s | The Mountain Table and the café have mounted |
| 16.3–19.8 s | Chitthi Ghar, the temple, the shops kit (19.7 s) and the House of Fortune (19.8 s) |
| 20.8 / 26.8 s | Library looks ready / houses ready |
| **35.4 s** | **The Kashmiri hall mounts last.** Its 3.8 MB `venue.glb` arrives at 22.4 s; its lightmap is only requested after that (26.9 s) and arrives at 34.0 s |
| 35.7 → **55.7 s** | **Shader compile: 20 s**, almost all of it one 17.7 s main-thread task (D3D11 links the programs serially) |
| 57.7 s | Revealed ("Lighting the lanterns…" clears) |

The dev server is the same apart from the first seconds: 59.4 s in total, with compiling taking 19.8 s.

## Where the time goes

1. **Shader compile, about 20 s (35 %).** Every distinct material set-up in town is one GPU program: about 215, more with the cut-out (alpha-to-coverage) variants. The town compiles them all before showing anything, which is right because it avoids the freezes when venues appear. But on D3D11 the driver links them one by one. A returning visitor's browser keeps compiled shaders, which is why the user sees about 20–35 s rather than about 60 s.
2. **Main-thread building, about 20 s of long tasks (0.2–2.7 s each) during loading.** Venues and the shops kit build their geometry in JavaScript: the shop kit, the House of Fortune's build, the café salon, the Kashmiri glTF parse, plus texture decode. While these run, finished downloads wait. Small files show "responses" taking 13–18 s; that is the main thread being busy, not the network.
3. **The Kashmiri hall's chain.** It downloads its model, then its lightmap (sequential), and is the last venue in by 15 s. The town waits for it.
4. **Downloads are not the bottleneck locally:** 47 MB in total (production), with the largest files arriving within 0.4–3.5 s. Over a real network (a phone on 4G), 47 MB would dominate: about 40 s at 10 Mbit/s.

## Proposals (not done yet; each needs a check on visual parity)

| # | Change | Expected gain | Risk |
|---|---|---|---|
| L1 | Fetch the Kashmiri hall's lightmap at the same time as its model, not after | About 7 s off the cold load (the hall would mount at about 28 s) | None (data loading only) |
| L2 | Show the town once what is **near the arrival** has compiled; compile the far venues (temple, Kashmiri hall) in the background behind cards, one per frame | About 10–15 s sooner to the first walkable view | Low: far venues pop in at most once, behind their window cards |
| L3 | Reduce program variants: share materials that differ only in colour (vertex colours or uniforms); the venue owners' materials are the main source | Fewer programs, so a shorter compile and less GPU memory | Medium: touches venue materials (owners) |
| L4 | Move venue geometry building (shop kit, House of Fortune, café salon) into a Web Worker, or cache the built geometry on the server as glTF | Up to about 15 s less main-thread work | High effort |
| L5 | Download budget for phones: the 47 MB against the provisional 40 MB budget (asset audit), with KTX2 for the remaining JPG/PNG textures | Network time on phones | Medium (asset pipeline) |

L1 and L2 are shared town code (mine), so I can do them next if you agree. L3–L5 involve the venue owners or the asset pipeline.
