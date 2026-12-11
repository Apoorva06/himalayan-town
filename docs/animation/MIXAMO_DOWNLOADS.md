# Mixamo downloads: checklist for the user

Mixamo needs your free Adobe login, so only you can download. Nothing waits on this: CC0 and hand-keyed stand-ins
are in place and each Mixamo clip replaces one of them when it arrives. Mixamo's terms allow use inside the game; the
raw files are never shipped (they stay in `assets-src/`, which is not served), only clips packed into our GLBs.

**Where:** save every file in `assets-src/animations/mixamo/` with the file name in the first column. Save a dated
copy of Adobe's Mixamo FAQ / terms page as `assets-src/licences/2026-12-xx_mixamo-terms.pdf`.

**Settings for every clip** (Download dialog): Format **FBX Binary (.fbx)** · Skin **Without Skin** · Frames per
second **30** · Keyframe Reduction **none**. Character: the default "Y Bot" is fine (all Mixamo clips share one
skeleton). **In Place: ticked** for every clip that moves (walks, turns, dances); clips without the box are fine as
they are. Leave Overdrive / Character Arm-Space at their defaults unless the row says otherwise.

Names are Mixamo's search names; pick the closest-looking result when several exist (note which in the last column).

**Arrived 11 Dec 2026** (ticked below, plus `walk_female`, extra seated clips and two cheers; contact sheets `mixamo-contact-sheet-1..3.png`). They were downloaded with the skin, which is stripped when packing.

## Priority 1: human basics
| ☐ | File name | Search on Mixamo | In place | Replaces |
|---|---|---|---|---|
| ☑ | `idle_breathing.fbx` | Breathing Idle | — | idle |
| ☑ | `idle_happy.fbx` | Happy Idle | — | idle variant |
| ☑ | `idle_weight_shift.fbx` | Weight Shift | — | idle variant |
| ☑ | `walk.fbx` | Walking | ✓ | walk |
| ☐ | `walk_slow.fbx` | Slow Walking (or "Female Walk") | ✓ | stroll |
| ☑ | `run.fbx` | Jogging | ✓ | run |
| ☑ | `turn_left.fbx` | Left Turn | ✓ | turning in place |
| ☑ | `turn_right.fbx` | Right Turn | ✓ | turning in place |
| ☑ | `stand_to_sit.fbx` | Stand To Sit | — | sit.down |
| ☑ | `sitting_idle.fbx` | Sitting Idle | — | sit.idle |
| ☑ | `sit_to_stand.fbx` | Sit To Stand | — | stand.up (today: sit-down reversed) |
| ☑ | `sit_ground.fbx` | Sitting (search "sitting ground" / "cross legged") | — | sit.cross |
| ☐ | `sit_ground_down.fbx` | Stand To Sit on the ground (search "sit floor") | — | transition to sit.cross |
| ☑ | `wave.fbx` | Waving | — | wave.hello |
| ☑ | `clapping.fbx` | Clapping | — | clap |
| ☑ | `sitting_clap.fbx` | Sitting Clap | — | seated audience clap |
| ☑ | `laughing.fbx` | Laughing | — | laugh |
| ☑ | `talking_1.fbx` | Talking | — | talk.gesture |
| ☑ | `talking_2.fbx` | Talking (a second variant) | — | talk variety |
| ☑ | `sitting_talking.fbx` | Sitting Talking | — | seated conversation |
| ☑ | `nodding.fbx` | Head Nod Yes (or "Agreeing") | — | listen.nod |
| ☑ | `drinking.fbx` | Drinking | — | drink.cup |
| ☑ | `pointing.fbx` | Pointing | — | point |
| ☑ | `bow.fbx` | Quick Formal Bow | — | performer bow |

## Priority 2: venues and work
| ☐ | File name | Search on Mixamo | In place | Replaces |
|---|---|---|---|---|
| ☐ | `guitar.fbx` | Guitar Playing | — | guitar |
| ☐ | `drums.fbx` | Playing Drums (or "Drummer") | — | dhol (base) |
| ☐ | `singing.fbx` | Singing | — | sing.mic |
| ☐ | `cheering.fbx` | Cheering | — | celebrate win |
| ☐ | `typing.fbx` | Typing | — | writing base (seated) |
| ☐ | `writing.fbx` | Writing (if present) | — | write.pen |
| ☐ | `picking_up.fbx` | Picking Up Object | — | pick / serve |
| ☐ | `stirring.fbx` | Stirring (or "Cooking") | — | stir, prepare chai |
| ☐ | `opening_door.fbx` | Opening Door (or "Open Door Outwards") | — | door interaction |
| ☐ | `praying.fbx` | Praying | — | temple prayer |
| ☐ | `dancing_folk.fbx` | a slow, calm folk or circle dance (search "folk dance"); skip if nothing is calm | ✓ | Nati base only if one fits (the Nati most likely needs mocap) |

## Bonfire (7 Dec 2026): seated by the fire
Same settings as above: FBX Binary, **Without Skin**, **30 fps**, Keyframe Reduction none; none of these move, so
**In Place** does not apply (leave it unticked; tick it only if Mixamo shows the box). The bonfire plays them through
`src/world/bonfire/clips.ts` (BONFIRE_CLIPS): once packed into the library each replaces its hand-keyed stand-in by name.
Rows marked P1 above are also needed here (download once).
| ☐ | File name | Search on Mixamo | In place | Replaces |
|---|---|---|---|---|
| ☑ | `stand_to_sit.fbx` (P1) | Stand To Sit | — | sit.down (bench, log, stone) |
| ☑ | `sit_to_stand.fbx` (P1) | Sit To Stand | — | stand.up (today: sit-down reversed) |
| ☑ | `sitting_idle.fbx` (P1) | Sitting Idle | — | fire.idle.* (seated idle) |
| ☐ | `fire_sitting_idle_2.fbx` | Sitting Idle (a second, different variant) | — | idle variety (weight shifts) |
| ☑ | `sitting_talking.fbx` (P1) | Sitting Talking | — | conversation by the fire (later) |
| ☐ | `fire_sitting_drinking.fbx` | search "Sitting Drinking"; if none, `drinking.fbx` (P1, Drinking) | — | fire.chai.* |
| ☐ | `fire_warm_hands.fbx` | search "warming hands" or "cold"; skip if nothing fits | — | fire.hands.* |
| ☐ | `fire_rub_hands.fbx` | search "rubbing hands"; skip if nothing fits | — | fire.rub.* |

## Not on Mixamo (hand-keyed here, or needing mocap)
namaste, holding / drinking from a kulhad, crushing ginger, pouring from a kettle or samovar, santoor, bansuri,
dhol (Himachali style), wax sealing, folding a letter, tarot spread and flip, drawing a token, tying a ribbon,
offering flowers, garland, **Himachali Nati** (needs mocap or careful hand animation: E06.1).
