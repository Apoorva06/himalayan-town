# Quick travel and the wishing guide (`worktree-travel`)

A "Go to" panel (M or G opens it, Esc closes it), soft travel between places, hidden places that unlock once a visitor finds them on foot, and a guided wishing ritual. The module is self-contained:

| File | What it holds |
|---|---|
| `src/world/config/travel.json` | destinations, arrival anchors, ritual numbers, transition timings, the **demo** `activityStatus` |
| `anchors.ts` | pure: resolve an anchor against buildings, places or landmarks; free-spot search |
| `transition.ts` | pure: fade or glide plan, mist and move over time |
| `discovery.ts` | pure: walking discovery, the visible list, localStorage |
| `bus.ts` | tiny typed event bus, de-duplicated by event id |
| `ritualFlow.ts` | pure ritual state machine, plus the `RitualAdapter` interface |
| `controller.ts` | the only impure part: travelTo, the 4 Hz watcher, registries |
| `src/ui/travel/` | the page overlay: `TravelUi.tsx`, `travel.css`, `icons.tsx` |

## Hooks for V04 (town)

1. **Mount (already added, 3 lines in `src/world/town/NewTownScene.tsx`, marked `[travel hook]`):** a lazy `TravelUi` inside `NewTownUi`, shown only with `?travel=1`. To ship it, drop the flag.
2. **Walk mode:** travel moves the shared `player` (`src/player/input.ts`), so the visitor needs to be walking. The preview link uses `&pose=entrance`, which starts in walk mode. To ship it, either show `TravelUi` only in walk mode, or switch to walk mode on the first travel (App's `mode` state).
3. **Building anchors** read the live `useTown` buildings, so moves made with the placement tool are followed. Destinations name building ids (`main_stage`, `craft_shop_4`, `fortune_cabin`, `chitthi_ghar`, `mountain_table`, `international_cafe`, `kashmiri_hall`, `bookshop`, `temple`). If an id changes, update `travel.json`.
4. **Place anchors** read `townGround.json` areas by name (`Welcome garden`, `Forest bonfire`, `Stargazing terrace`; `The Whispering Garden|Whispering Garden|Harsingar garden`) plus `square.tree`. When `export_town.py` regenerates `townGround.json` from the drawing plan, the anchors follow. Each one has a `fallback` taken from the drawing plan.
5. **Landmarks:** `registerTravelLandmark(id, { x, z, rotationY /* degrees */ })`
   - `'wishing_tree'`: the trunk base and facing. In the xmas-tree branch, call it with `WISH.worldSlot`, or with the tree's placed slot, with `facing / DEG`. Until then the tree waits beside the main stage (stage-local `[6.5, 0.5]`).
   - `'spring'`: the still pool's centre, with local +z pointing at the stream's `reflection_spot`.
6. **Activity:** `setActivity(activityId, { en, hi } | null)` replaces the demo badges once events exist.

## Hooks for the ritual (xmas-tree / ritual)

`setRitualAdapter(adapter)` plugs in the real ritual. Every method is optional, and anything left out falls back to the guide's stub UI:

```ts
interface RitualAdapter {
  start?(): void;                                   // "Make a wish" pressed
  onArriveSpring?(): boolean | void;                // show the reflection; return true to call ritualFlow.dispatch({type:'REFLECTED'}) yourself
  openWishCard?(): Promise<WishDraft | null>;       // the real write-a-wish card (private by default)
  onCarry?(wish: WishDraft): void;                  // ribbon in hand
  onArriveTree?(wish, visitor: [x, y, z]): void;    // e.g. treeEvents.emit('ritual.tieHere', { visitor, text: wish.text })
  tie?(wish: WishDraft): Promise<void>;             // tie + bloom; resolve when bloomed
  cancel?(): void;
}
```

The controller is `ritualFlow`, with `start()`, `goToSpring()`, `goToTree()`, `onArriveSpring()`, `onArriveTree()`, `write(wish)`, `tie()`, `cancel()` and `dispatch(event)`. The states are `idle → toSpring → reflecting → writing → carrying → atTree → tying → bloomed`.

Every step can also be done on foot: the watcher sends `ARRIVE_SPRING` / `ARRIVE_TREE` when the visitor walks within `ritual.arriveRadius` during the guide. A "Make a wish" hint appears within `ritual.hintRadius` of the tree.

## Multiplayer

A travel is a position change plus two events on `travelEvents`:
- `travel.depart` `{ id, travelId, who, to, from, at }`
- `travel.arrive` `{ id, travelId, who, to, x, z, heading, at }`

Ids are unique, and a repeated id is dropped (de-duplication). There is no networking code. Note for S01: the server's `acceptMove` speed check (MAX_SPEED 8 m/s) will reject the jump unless it accepts a move that follows a `travel.depart`.
