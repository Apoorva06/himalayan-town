# Shared book library (VR.2, started 4 Dec 2026 by the House of Fortune)

Reusable books for every venue (the Mountain Table, the Literary Café, Chitthi Ghar, ...): real, readable, original
spines in one atlas and one instanced draw call per venue.

- `titles.json`: 63 titles (public-domain classics such as Kim, Gitanjali, Meghaduta, Rajatarangini, Brihat Samhita, or
  invented ones), each with a binding style (leather, cloth, label, paper, pothi) and colour; English and Devanagari.
- `spines.ts`: the atlas layout (2048 × 1024, 32 × 2 cells of 64 × 512 px; cell 63 = page edges) and the painter
  (own designs, OFL fonts). Baked to `public/assets/textures/books/spines-atlas.ktx2` by `node tools/books/bake_spines.mjs`
  (dev server running, shared fonts present); the canvas painter is the runtime fallback.
- `layout.ts`: pure placement: `fillShelf()` (varied heights, widths and depths, leaning books, small flat stacks, gaps for
  objects, no two neighbours with the same spine) and `flatStack()`.
- `Books.tsx`: `<Books books={...} />`, one InstancedMesh; a shader picks each instance's spine cell; covers take the spine's
  colour, top/bottom/fore-edge the page cell.

To add titles: append to `titles.json` (keep 63 + pages, or grow the atlas rows), re-run the bake, update the manifest
entry. Not yet in the material library's CATALOGUE.md (that file belongs to the material-library worktree): its owner
should link VR.2 here.
