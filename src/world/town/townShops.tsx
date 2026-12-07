/**
 * The six real artisan-street shops in the town (adapter for worktree-shops, docs/shops/V04_API.md), replacing the
 * greybox stalls: each layout slot (config/townShops.json) gets its shop at the slot's position and turn, standing on the
 * terrain. Pure helpers give the town its collision, camera clearance and light sources from the shops' own data.
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import slots from '../config/townShops.json';
import { Shop, setShopLight, blockedWorld, shopLightSource, type Placement as ShopPlacement } from '../buildings/shops';
import { cameraClear } from '../config/shops';
import { groundY } from '../terrain/terrain';
import { DEG, type TownBuilding } from './layout';
import { useTown, type Light } from './store';

// ?off=realshops: the old greybox stalls again (before/after comparisons)
const OFF_REAL = typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('off') ?? '').split(',').includes('realshops');
export const SHOP_SLOTS = (OFF_REAL ? {} : slots.slots) as Record<string, string>;
export const shopIdOf = (b: Pick<TownBuilding, 'id'>): string | null => SHOP_SLOTS[b.id] ?? null;
export const shopAt = (b: Pick<TownBuilding, 'x' | 'z' | 'rotationY'>): ShopPlacement => ({ x: b.x, z: b.z, rotY: b.rotationY * DEG });

/** The shops standing now (id and placement), from the live building list (pure). */
export function townShops(buildings: TownBuilding[]): { id: string; building: string; at: ShopPlacement }[] {
  return buildings.filter((b) => b.kind === 'shop' && shopIdOf(b)).map((b) => ({ id: shopIdOf(b)!, building: b.id, at: shopAt(b) }));
}
/** Walking: the shops' own colliders (body to the counter face, the opening-soon easel), exact at any turn. */
export const shopBlocker = (shops: ReturnType<typeof townShops>) => (x: number, z: number, r: number) =>
  shops.some((s) => Math.abs(x - s.at.x) < 6 && Math.abs(z - s.at.z) < 6 && blockedWorld(s.id, x, z, s.at, r));
/** Camera: inside a shop or in its storefront zone (hood, awning, blade sign) = solid. y is the world height. */
export const shopCameraSolid = (shops: ReturnType<typeof townShops>, x: number, y: number, z: number) =>
  shops.some((s) => Math.abs(x - s.at.x) < 7 && Math.abs(z - s.at.z) < 7 && !cameraClear(s.id, x, y, z, s.at, groundY(s.at.x, s.at.z)));
/** One declared light per shop for the town's light pool (no real lights in the shops). */
export const shopLights = (shops: ReturnType<typeof townShops>) => shops.map((s) => {
  const l = shopLightSource(s.id, s.at, groundY(s.at.x, s.at.z));
  return { x: l.x, y: l.y, z: l.z, color: new THREE.Color(l.color), intensity: l.intensity, distance: l.distance, decay: l.decay };
});

const SHOP_LIGHT: Record<Light, 'dusk' | 'twilight' | 'night'> = { dusk: 'dusk', twilight: 'twilight', night: 'night' };

function TownShop({ b }: { b: TownBuilding }) {
  const live = useTown((st) => st.buildings.find((x) => x.id === b.id));
  const id = shopIdOf(b);
  if (!live || !id) return null;
  return <Shop id={id} position={[live.x, groundY(live.x, live.z), live.z]} rotationY={live.rotationY * DEG} ownSnow farDistance={30} />;
}

/** All the street's shops; follows the town's light. */
export function TownShops({ buildings }: { buildings: TownBuilding[] }) {
  const light = useTown((s) => s.light);
  useEffect(() => { setShopLight(SHOP_LIGHT[light]); }, [light]);
  return <>{buildings.filter((b) => b.kind === 'shop' && shopIdOf(b)).map((b) => <TownShop key={b.id} b={b} />)}</>;
}
