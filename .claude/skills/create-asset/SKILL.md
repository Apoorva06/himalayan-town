---
name: create-asset
description: Create, source or process one asset (Blender model, texture, sound, font) with provenance.
disable-model-invocation: true
argument-hint: "<asset description>"
---
Asset: $ARGUMENTS

1. Read TECHNICAL_SPEC §7 (Blender), §9 (pipeline/budgets) and §10 (sources). For audio, also read §6.
2. Source in this order: own work (Blender + Python generator, own recording) → Poly Haven / ambientCG (CC0) → other CC0/CC-BY sources. Reject NC, ND and unknown licences. Verify the licence on the asset's page.
3. Put raw files in `assets-src/<kind>/` and processed files in `public/assets/<kind>/`. Keep Blender scripts deterministic (params + seed).
4. Check the budget (size, tris, texture dimensions, loudness/peak for audio).
5. Add an `assets.manifest.json` entry: id, file, source, author, license, attribution, modifications, date.
6. Report: the files, licence, measured size and budget result, and anything that needs the user (installs, recordings, accounts).
