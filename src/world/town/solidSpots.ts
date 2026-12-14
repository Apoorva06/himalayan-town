/**
 * Thin solid things outdoors that no venue or building collider covers (lantern and gate posts, the wishing board, signs,
 * shop-front woodwork, porch details): the avatar used to walk through them. The points are made from the drawn town by
 * scripts/diag/walkthrough.mjs, for the suggested layout only. `?solid=0` leaves them out (the scan uses it).
 */
import { setExtraColliders } from '../../physics/extraColliders';
import data from '../config/solidSpots.json';
import { useTown } from './store';

const OFF = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('solid') === '0';
const circles = (data.spots as number[][]).map(([x, z]) => ({ x, z, r: data.radius }));

const apply = (variant: string) => setExtraColliders('solid-spots', !OFF && variant === 'suggested' ? { boxes: [], circles } : null);
apply(useTown.getState().variant);
useTown.subscribe((s, before) => { if (s.variant !== before.variant) apply(s.variant); });
