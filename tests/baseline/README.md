# Baseline screenshots (REG-01)

Automated headless capture was tried on 2026-11-30 (Chrome `--headless=new --screenshot`, with both SwiftShader and the hardware GPU). The HTML overlay rendered, but **the 3D canvas came out blank**, so no images were committed. Playwright (step A2) will automate this with real waits.

Manual capture for now: run `npm run build && npm run preview`, open http://localhost:4173 in Chrome on the Dell laptop at 1366×768 and save these as PNGs here:

1. `tour.png`: the initial tour view, after waiting 5 s.
2. `walk-entrance.png`: click "Enter the town" and wait 2 s.
3. `walk-square.png`: hold W until "You are at: Central square" appears.
