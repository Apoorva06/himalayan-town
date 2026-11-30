import { getLocation } from './locations';

/** Single source for objects that are both drawn and collided with. */
export const SPAWN = { x: 0, z: 46, heading: Math.PI };
export const TREE = { x: -5, z: -5, collisionRadius: 3.6 };
export const STAGE = { ...getLocation('stage').position, rotation: getLocation('stage').orientation, w: 8, d: 5 };
export const MAIN_FIRE = { ...getLocation('fire_main').position, scale: 1, collisionRadius: 1.6 };
export const SMALL_FIRE = { ...getLocation('fire_small').position, scale: 0.6, collisionRadius: 1.0 };
export const SPRING = { ...getLocation('spring').position, collisionRadius: 3.4 };
export const GATE = { z: 50, postX: 4, postHalf: 0.4 };
export const CAFE = { ...getLocation('cafe_main').position, rotation: getLocation('cafe_main').orientation };
