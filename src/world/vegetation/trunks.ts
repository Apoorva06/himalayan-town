/**
 * How much room each tree of the vegetation library takes at body height (metres at scale 1), measured from the library's
 * models (11 Dec 2026: visitors walked through the big trunks and the low boughs of the young conifers). One table for
 * every collision source. Shrubs, ferns and grass are not here: they are walked through.
 */
const TRUNK: Record<string, number> = {
  // young conifers wear boughs to the ground: the inner skirt blocks, not only the hidden trunk
  deodar_young: 0.65, bluepine_young: 0.6, silverfir_young: 0.55,
  // grown trees: the trunk with its root flare
  deodar_mature_a: 0.6, deodar_mature_b: 0.55, deodar_giant: 1.25,
  bluepine_mature: 0.5, bluepine_old: 0.68, silverfir_mature: 0.6, silverfir_tall: 0.8,
  chinar_young: 0.3, chinar_mature: 0.75, chinar_old: 1.05,
  cherry_young: 0.2, cherry_mature: 0.3, cherry_old: 0.35, cherry_leaning: 0.3,
  poplar_young: 0.2, poplar_mature: 0.25, poplar_old: 0.35,
  willow_young: 0.2, willow_weeping: 0.42, willow_pollard: 0.32,
  harsingar_small: 0.15, harsingar_mature: 0.2,
};

/** The collider radius of a library item as placed; 0 for anything that is not a tree. */
export const trunkRadius = (item: string, scale = 1): number => (TRUNK[item] ?? 0) * scale;
