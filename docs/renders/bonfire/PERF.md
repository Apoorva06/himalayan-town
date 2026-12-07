# Bonfire performance

Laptop (Intel Iris Xe, Direct3D 11 via ANGLE), Chrome headless, 1600×900, dev server; frame times from the page (requestAnimationFrame), so the laptop's 30/60 Hz pacing and other running sessions show in the numbers. Night, standing still, 3-5 s per view.

## Previews (isolated, effects on and off, high and low quality)

| Fire | Quality | Effects | View | FPS | p50 ms | p95 ms | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| main | high | on | eye | 39.3 | 25.2 | 27.5 | 50 | 188,329 |
| main | high | on | close | 42.9 | 23.3 | 25.4 | 42 | 200,861 |
| main | high | on | wide | 46.9 | 21.2 | 23.3 | 51 | 92,045 |
| main | high | off | eye | 32.8 | 25.3 | 61.9 | 44 | 250,497 |
| main | high | off | close | 35.8 | 22.3 | 59 | 38 | 269,827 |
| main | high | off | wide | 28.1 | 28 | 68.9 | 47 | 137,205 |
| main | low | on | eye | 52.5 | 18.3 | 20.2 | 49 | 127,289 |
| main | low | on | close | 59.7 | 16.6 | 18.3 | 41 | 95,545 |
| main | low | on | wide | 60.0 | 16.7 | 17.1 | 47 | 63,683 |
| main | low | off | eye | 44.5 | 18 | 51.5 | 43 | 202,977 |
| main | low | off | close | 42.3 | 18.8 | 52.1 | 39 | 202,161 |
| main | low | off | wide | 45.2 | 18.6 | 50.9 | 42 | 82,731 |
| spring | high | on | eye | 33.6 | 24.4 | 50.5 | 80 | 333,865 |
| spring | high | on | close | 29.5 | 26.3 | 62.8 | 71 | 333,145 |
| spring | high | on | wide | 30.4 | 33.9 | 74.6 | 93 | 337,247 |
| spring | high | off | eye | 38.3 | 21.9 | 48 | 75 | 333,351 |
| spring | high | off | close | 30.6 | 24.4 | 57.7 | 66 | 332,631 |
| spring | high | off | wide | 31.3 | 18.4 | 74.1 | 88 | 336,733 |
| spring | low | on | eye | 31.2 | 32.9 | 34.7 | 80 | 333,461 |
| spring | low | on | close | 28.8 | 34.9 | 37.3 | 71 | 332,881 |
| spring | low | on | wide | 30.7 | 32.6 | 36 | 91 | 331,279 |
| spring | low | off | eye | 40.0 | 27.5 | 34.4 | 75 | 333,211 |
| spring | low | off | close | 33.7 | 29.7 | 31.7 | 66 | 332,631 |
| spring | low | off | wide | 36.3 | 27.9 | 29.5 | 86 | 331,029 |

## Integrated town (high quality; bonfire layer on vs off at the same cameras)

| View | FPS on/off | p95 ms on/off | Draw calls on/off | Triangles on/off | Textures on/off | Programs on/off | Point lights | Shadow maps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| main_approach | 22.8 / 60 | 50.2 / 16.8 | 123 / 101 | 446,003 / 289,089 | 207 / 197 | 321 / 357 | 5 / 5 | none |
| main_eye | 33.2 / 60 | 50 / 16.8 | 60 / 44 | 222,039 / 35,955 | 207 / 197 | 321 / 357 | 5 / 5 | none |
| main_wide | 30.1 / 50.7 | 33.9 / 33.5 | 166 / 144 | 551,407 / 416,957 | 214 / 202 | 321 / 357 | 5 / 5 | none |
| spring_eye | 35.8 / 35.3 | 33.6 / 83.3 | 136 / 109 | 312,721 / 276,237 | 214 / 202 | 321 / 357 | 5 / 5 | none |
| spring_wide | 38.9 / 53.4 | 33.5 / 27.1 | 136 / 112 | 315,575 / 279,271 | 214 / 202 | 321 / 357 | 5 / 5 | none |
| square | 16.2 / 31.3 | 166.8 / 62.6 | 543 / 522 | 613,155 / 576,317 | 316 / 304 | 321 / 357 | 5 / 5 | none |

## Integrated town (low quality; bonfire layer on vs off at the same cameras)

| View | FPS on/off | p95 ms on/off | Draw calls on/off | Triangles on/off | Textures on/off | Programs on/off | Point lights | Shadow maps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| main_approach | 35 / 59 | 33.5 / 16.8 | 113 / 92 | 393,818 / 254,110 | 204 / 197 | 311 / 320 | 4 / 4 | none |
| main_eye | 29.2 / 52.3 | 50.1 / 17.3 | 62 / 46 | 213,311 / 44,417 | 204 / 197 | 311 / 320 | 4 / 4 | none |
| main_wide | 24.2 / 21.7 | 116.6 / 83.3 | 143 / 125 | 474,791 / 376,531 | 212 / 202 | 313 / 322 | 4 / 4 | none |
| spring_eye | 39.8 / 60 | 33.5 / 16.8 | 136 / 109 | 312,457 / 276,237 | 212 / 202 | 313 / 322 | 4 / 4 | none |
| spring_wide | 46.8 / 58.6 | 33.5 / 16.9 | 134 / 112 | 296,281 / 279,271 | 212 / 202 | 313 / 322 | 4 / 4 | none |
| square | 25.9 / 28.3 | 66.6 / 50.1 | 526 / 511 | 596,874 / 560,814 | 314 / 304 | 313 / 322 | 4 / 4 | none |
