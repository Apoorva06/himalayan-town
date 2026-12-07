# Entrance shops (artisan street): integration API for V04

Six shops from one shared Kath-Kuni shopfront kit, each with its own palette, door, sign, window and interior.
Data in one JSON file; pure helpers for collision, anchors, light sources and states. Nothing global is changed.
Branch `worktree-shops` (based on worktree-v04-town). Preview: `/?venue=shops` on the dev server.

| id | shop | theme | default state | feeling |
|---|---|---|---|---|
| `pashmina` | Pashmina & Shawls · पश्मीना और शॉल | pashmina | opening_soon | ivory and burgundy, elegance |
| `kashmiri-crafts` | Kashmiri Crafts · कश्मीरी शिल्प | papier_mache | opening_soon | turquoise and crimson, wonder |
| `kahwa` | Kahwa, Saffron & Kangra Tea · कहवा, केसर और कांगड़ा चाय | kahwa | opening_soon | green and amber, comfort |
| `woollens` | Kullu Woollens · कुल्लू ऊनी वस्त्र | woollens | opening_soon | red and mustard, warmth |
| `everlasting-garden` | The Everlasting Garden · सदाबहार बगिया (the user's own brand) | crochet | **open** | pink and pastel, romance |
| `popup` | Guest Artisan Pop-up · अतिथि कारीगर (this event: Himalayan art) | popup | opening_soon | terracotta and linen, curiosity |

## Component

```tsx
import { Shop, setShopLight } from './world/buildings/shops';

<Shop
  id="kahwa"                 // shops.json id
  position={[x, y, z]}       // footprint centre; y = street level at the shop front
  rotationY={rotY}           // three.js rotation.y; the shop front (local +z) faces the street
  state="opening_soon"       // open | opening_soon | link_out; omitted = shops.json state
  ownSnow={true}             // roof, sill, shutter, canopy and garland snow; false when town-wide snow takes over
  farDistance={30}           // far version beyond this (8% hysteresis)
  animate={true}             // blade-sign sway (the samovar steam always runs; it is 7 sprites)
/>
setShopLight('dusk' | 'twilight' | 'evening' | 'night');   // call when the town's time of day changes
```

The component reads the active camera itself (close/far switch per shop). It brings no sky, terrain, fog, weather or lights.
Goods are instanced across all mounted shops: one `InstancedMesh` per goods kind for the whole scene, added once to the
scene root (`shops-goods` group) and shared; a shop in its far version removes its instances.

## Frames, data

- Local frame: metres from the footprint centre; +z = street (front), +x = right when facing the shop, y up from the street.
- Footprints 3.6–4.6 m wide × 4.2 m deep; the counter face is at local z = 1.92. Visitors browse from the street apron.
- `toWorld(x, z, at)` / `toLocal(wx, wz, at)` with `at = { x, z, rotY }` (`src/world/config/shops.ts`).
- Config: `src/world/config/shops.json` (name EN/HI, tagline, state, footprint, style, palette, anchors, sounds,
  animations, partner, pop-up modules). Validation: `shopsErrors(file)` (unit-tested).

## Collision

- `shopColliders(id, state?)`: local boxes `[minX, maxX, minZ, maxZ]`: the body up to the counter face, plus the
  opening-soon easel in front while `opening_soon`.
- `blockedLocal(id, x, z, r = 0.35, state?)`, `blockedWorld(id, wx, wz, at, r?, state?)`: exact for any rotation (the point
  is turned into the local frame). Use from the town's `blocked()` for points near each shop.

## Camera clearance (for the town camera)

- `cameraClear(id, wx, wy, wz, at, groundY?)`: false when a camera point is inside a shop or in the storefront zone under
  its hood, awning, blade sign and lantern (from 1.8 m up, up to 1.25 m into the street).
- `pullCamera(head, want, shops)`: pulls a wanted camera position towards the walker's head until it is clear of every
  shop. The preview's follow camera uses it, and V04's camera should too, near the shops. It is unit-tested for rotated
  placements.
- Lamp halos fade out as the camera comes within 2.5 m (they no longer blow out up close). Lamp glass and string bulbs
  are less emissive.

## Storefront variety (data)

`style.front` per shop: `front` (bay | counter | doorWindow), `hood` (timber | cloth | slate | none), `signMount`
(fascia | lintel | hanging | painted), `display` (tables | cabinets | shelves | racks | arches | panels). Collision is
unchanged: the body still ends at the counter face; the pashmina and garden bays project 0.3 m and stay inside the
collider margin.

## Anchors (local; `anchorWorld(id, anchor, at)` turns them)

| anchor | what |
|---|---|
| `counter` | counter top centre |
| `shopkeeper` | seat spot, `faceDeg` 180 (facing the street) |
| `display` | the main display focus |
| `sign` | main sign centre |
| `blade` | hanging blade sign (perpendicular to the street) |
| `link_anchor` | interaction point for the partner / artisan link (opening_soon and link_out) |
| `artisan_note` | "Become a town artisan" note on the post (opening_soon), for a future link or QR |
| `visitor` | where a visitor stands to browse (faces the shop) |
| garden only: `jewellery_table`, `gifts_corner` | the Everlasting Garden's jewellery counter and personalised-gifts shelf |

Sounds per shop (shared event names): `shop.bell`, `shop.ambience`, plus `shop.shutter`, `shop.chime`, `shop.samovar`.
Animations: `shop.blade_sway`, `shop.shutter_open`, `shop.bauble_turn`, `shop.samovar_steam`, `shop.garland_sway`,
`shop.string_lights`. Positions: use the anchors (bell = `counter`, ambience = `display`).

## Light sources (no real lights in the shops)

- **No point lights at all** in the shops (unit-tested: no light in the code). Light comes from emissive lamp glass, string
  bulbs and window glow, a baked "lamp" self-light on inside surfaces (albedo × baked pools × warm white tinted by each
  shop's palette, 2700–3200 K feel), baked warm pools on the façade (`warm` vertex channel), and additive glow sprites
  (ground pools, counter spotlights, halos).
- **One declared source per shop, as data**, for the town's 5-light pool: `shopLightSource(id, at, groundY, state)` →
  `{ id, x, y, z, color, intensity, distance, decay }` (`#ffbe7a`, 5.5, 8 m; ×0.7 while opening soon). Feed these into
  `LightDirector.setVirtual('shops', ...)` (the preview does exactly this).

## Heights and chimneys

Pashmina, Kashmiri crafts and the Everlasting Garden have 2 storeys; kahwa and Kullu woollens 1½; the pop-up 1 (`style.storeys`). Upper floors are exterior only. Footprints and anchors are unchanged. Each shop has a chimney; its smoke anchor (local, the top of the stack) is `buildShop(id).chimney` and the shop root's `userData.chimney`. Nothing above 2.4 m reaches more than 1.3 m in front of the counter (unit-tested), so the street corridor stays clear.

## Far version

Beyond `farDistance` (30 m; back below 27.6 m): body block, roof slabs and snow, beam, counter, the lit front (one
quad), the main and blade signs, the loft window glow, the lantern halo. About 100 triangles and ~8 draw calls per shop.

## States

| state | what the shop shows |
|---|---|
| `open` | full display, shopkeeper seat (woollens: the knitting chair), shutters taken down |
| `opening_soon` | half-open carved shutters, warm light inside, crates and cloth bundles, a lit window teaser, the hand-painted easel "Opening soon · जल्द खुलेगा" with the shop name EN/HI, the "Become a town artisan" note |
| `link_out` | full display plus the brass "Partner link · साझेदार" plaque at `link_anchor` (data only; no networking) |

`stateFeatures(state)` lists these flags. The Everlasting Garden has `purchase: { enabled: false }`: purchasing is a
future function (data only).

## Pop-up modules (config, change per event)

`popup.panels[].print`, `popup.easels[]` (print indices into the atlas: 0–2 Kangra/Guler miniatures, 3–4 Chamba rumals),
`popup.goods` (`walnut`, `basket`, ...), `popup.maker` / `popup.featured` / `popup.event` (the chalkboard text). Text changes
need a re-bake of the atlas (below); until then the atlas is painted on a canvas at runtime.

## Assets it loads (shared paths, not copied)

- Shared material library (`src/materials`): stone-wall, deodar-aged, timber-structural-dark, wood-polished-walnut/honey,
  wood-weathered-exterior, slate-roof, plaster-lime, floorboards, iron-wrought, brass-antique, copper-aged, cotton-soft,
  linen-natural, rug-dhurrie, kullu-shawl-border, kashmiri-sozni, wool-himalayan, blanket-wool, cushion-upholstery,
  ceramic-glazed, parchment; emissive `window-glow`.
- `models/props/basket-wicker.glb` (pop-up), `models/props/plate-carved.glb` (library), through `prepareLibraryProp()`.
- Fonts `fonts/tiro-devanagari-hindi`, `fonts/kalam` (OFL; only for the canvas fallback).
- `textures/shops/signs-atlas-<key>.ktx2` (own work + public-domain prints; baked by `tools/shops/bake_signs.mjs`).
- Own work painted at runtime (no files): the crochet stitch normal map, the lace curtain, glow sprites.

## Needs from / notes for the V04 branch

- `prepareLibraryProp` is imported from `src/world/town/prepareLibraryProp.ts`; swap to the material library's when it merges.
- `Shop` imports the House of Fortune's geometry helpers (`buildings/houseOfFortune/kit.ts`); if V04 moves them, update
  `buildings/shops/kit.ts`.
- The KTX2 transcoder path is `/node_modules/three/examples/jsm/libs/basis/` (as the library and the House of Fortune);
  the production path needs the same fix as theirs.
- Call `setShopLight()` with the town's time of day; the shops' self-light is otherwise at `twilight`.
