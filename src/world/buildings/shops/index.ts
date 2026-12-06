/**
 * The six entrance shops (artisan street). V04 integration: see docs/shops/V04_API.md.
 *   <Shop id="pashmina" position={[x, y, z]} rotationY={r} state="opening_soon" ownSnow />
 * Pure helpers (colliders, anchors, light sources, states) live in src/world/config/shops.ts.
 */
export { Shop, type ShopProps } from './Shop';
export { setShopLight, type ShopLight } from './materials';
export {
  SHOPS, SHOP_STATES, anchorWorld, blockedLocal, blockedWorld, getShop, resolveState, shopColliders, shopLightSource, stateFeatures,
  toLocal, toWorld, type Placement, type ShopState, type LightSourceData,
} from '../../config/shops';
