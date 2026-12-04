/**
 * Which café look is shown. v5 (2 Dec 2026 visual pass) is the default: cream lime plaster, walnut floor, natural walnut
 * furniture, whitewashed ceiling boards, wool fabrics, a calmer palette and layered light (baked lamp and fire light, warm-white
 * room light, less town sky light indoors). `?cafeLook=v4` shows the look before the pass, for before/after comparison from the
 * same cameras, so each change can be tested on its own. (Read safely, so Node unit tests can import the café code.)
 */
export type CafeLook = 'v4' | 'v5';
const asked = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cafeLook');
export const CAFE_LOOK: CafeLook = asked === 'v4' ? 'v4' : 'v5';
