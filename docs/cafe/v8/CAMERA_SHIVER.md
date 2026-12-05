# Camera shiver in the International café (for the shared camera owner)

Date: 5 December 2026. Reported by the user ("at some angles the café still shivers"). Measured by the café session; **nothing changed in the shared camera** (owner: The Mountain Table session, T1/T1b).

## How to reproduce

- Build: branch `cafes-camera-integration` @ ab92122 (+ the build badge), served at http://localhost:4300.
- `node scripts/diag/turn-shiver.mjs <out.json> http://localhost:4300`
- At each pose it holds A for 3.2 s, then D for 3.2 s (a slow look round on the spot) and records the camera every frame.

**Measures**
- **Zigzag:** a frame where the head-to-camera distance reverses direction, with both changes over 2 cm (the camera going in, out, in).
- **Jump:** a camera step of more than 15 cm in one frame.

## Results

| Pose | Zigzags | Jumps | Worst step | Distance range | Example |
|---|---|---|---|---|---|
| ic-back-wall | 12 | 22 | 0.63 m | 1.29–2.52 m | heading 8.5–9.3 rad: 1.39 ↔ 1.52 m on consecutive frames |
| ic-front-wall | 8 | 21 | 0.64 m | 1.40–2.55 m | heading 5.3–5.8: 1.45 / 1.57 / 1.50; heading 1.36: −0.44 m in one frame |
| ic-balcony | 12 | 30 | 0.72 m | 0.87–2.94 m | heading 7.15–7.3: 2.00 → 2.15 → 2.13; heading 7.78: −0.51 m |
| ic-to-door | 4 | 2 | 0.24 m | 2.06–2.52 m | mild |
| ic-doorstep | 2 | 18 | 0.40 m | 3.03–3.42 m | mild |
| ic-inside | (frame rate too low in this run to judge) | | | | |

## Reading (from the numbers only)

Near walls, while the visitor turns, the camera alternates between "pulled in" and "eased out" on consecutive frames: the shiver.

A likely cause is the turning look-ahead (`PROBES`) and the spring arm disagreeing frame to frame as the heading crosses wall edges. Two candidate fixes:
- hysteresis on the arm's target distance;
- a limit on how fast the distance may change while turning.

The choice is the camera owner's. The café session will re-run the same script on any change and report.

Stays **open** in `docs/cafe/v7/ACCEPTANCE.md` until verified in a visitor walkthrough.
