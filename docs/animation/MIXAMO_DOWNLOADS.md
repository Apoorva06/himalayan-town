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

## Priority 1: human basics
| ☐ | File name | Search on Mixamo | In place | Replaces |
|---|---|---|---|---|
| ☐ | `idle_breathing.fbx` | Breathing Idle | — | idle |
| ☐ | `idle_happy.fbx` | Happy Idle | — | idle variant |
| ☐ | `idle_weight_shift.fbx` | Weight Shift | — | idle variant |
| ☐ | `walk.fbx` | Walking | ✓ | walk |
| ☐ | `walk_slow.fbx` | Slow Walking (or "Female Walk") | ✓ | stroll |
| ☐ | `run.fbx` | Jogging | ✓ | run |
| ☐ | `turn_left.fbx` | Left Turn | ✓ | turning in place |
| ☐ | `turn_right.fbx` | Right Turn | ✓ | turning in place |
| ☐ | `stand_to_sit.fbx` | Stand To Sit | — | sit.down |
| ☐ | `sitting_idle.fbx` | Sitting Idle | — | sit.idle |
| ☐ | `sit_to_stand.fbx` | Sit To Stand | — | stand.up (today: sit-down reversed) |
| ☐ | `sit_ground.fbx` | Sitting (search "sitting ground" / "cross legged") | — | sit.cross |
| ☐ | `sit_ground_down.fbx` | Stand To Sit on the ground (search "sit floor") | — | transition to sit.cross |
| ☐ | `wave.fbx` | Waving | — | wave.hello |
| ☐ | `clapping.fbx` | Clapping | — | clap |
| ☐ | `sitting_clap.fbx` | Sitting Clap | — | seated audience clap |
| ☐ | `laughing.fbx` | Laughing | — | laugh |
| ☐ | `talking_1.fbx` | Talking | — | talk.gesture |
| ☐ | `talking_2.fbx` | Talking (a second variant) | — | talk variety |
| ☐ | `sitting_talking.fbx` | Sitting Talking | — | seated conversation |
| ☐ | `nodding.fbx` | Head Nod Yes (or "Agreeing") | — | listen.nod |
| ☐ | `drinking.fbx` | Drinking | — | drink.cup |
| ☐ | `pointing.fbx` | Pointing | — | point |
| ☐ | `bow.fbx` | Quick Formal Bow | — | performer bow |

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

## Not on Mixamo (hand-keyed here, or needing mocap)
namaste, holding / drinking from a kulhad, crushing ginger, pouring from a kettle or samovar, santoor, bansuri,
dhol (Himachali style), wax sealing, folding a letter, tarot spread and flip, drawing a token, tying a ribbon,
offering flowers, garland, **Himachali Nati** (needs mocap or careful hand animation: E06.1).

## Phase 2 characters: the downloads that would most improve the people (6 Dec 2026)
Same folder and settings. In priority order; each replaces a hand-keyed or CC0 stand-in used by the venue NPCs
(`src/world/config/npcs.json`). Also useful: one Mixamo **character** (with skin, T-pose, FBX) such as "Remy" or
"Kate" as a second, more realistic body: the runtime dressing in `src/characters/` works on any body on the shared
skeleton.
| ☐ | File name | Search on Mixamo | Replaces / used by |
|---|---|---|---|
| ☐ | `sitting_talking.fbx` | Sitting Talking | reader.gesture (tarot reader, astrologer) |
| ☐ | `sitting_clap.fbx` | Sitting Clap | audience.clap (Kashmiri hall) |
| ☐ | `cross_legged_idle.fbx` | Sitting Idle (cross-legged / "Sitting Meditation") | sit.cross; musicians on the takht |
| ☐ | `standing_greeting.fbx` | Standing Greeting | namaste base (elderly host) |
| ☐ | `old_man_idle.fbx` | Old Man Idle | elderly host idle (replaces the runtime stoop) |
| ☐ | `talking.fbx` | Talking | talk.gesture (standing NPCs) |
| ☐ | `typing.fbx` / `writing.fbx` | Typing / Writing | write.pen (postmaster) |
| ☐ | `floating.fbx` | Floating / Treading Water (upper body) | fairy.hover |
| ☐ | `pointing.fbx` | Pointing | fairy.guide, point |
| ☐ | `pouring.fbx` | Pouring (or "Bartending") | pour.kettle, pour.samovar, barista |
| ☐ | `hammering.fbx` | Hammering (slow, small) | crush.strike pestle stroke (keeps the scheduler timing) |
| ☐ | `sit_to_stand_bench.fbx` | Sit To Stand (lower seat) | elderly host standing from the bench |
