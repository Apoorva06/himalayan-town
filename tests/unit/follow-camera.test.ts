import { describe, expect, it } from 'vitest';
import { cameraBack, cameraPlace, easeBack } from '../../src/player/followCamera';
import { cafeCameraFree, cafeCameraSolid, IC, IC_OUTER, insideCafe } from '../../src/world/config/internationalCafe';
import { AVATAR_HEIGHT, TALL_ADULT } from '../../src/player/avatarSize';

const centre = IC.centre;
const free = (inside: boolean) => (x: number, z: number) => cafeCameraFree(x, z, inside);
const solid = (inside: boolean) => (x: number, z: number) => cafeCameraSolid(x, z, inside);
/** The camera point for a player at (x, z) facing `heading`, and whether the view from it to the player crosses the building. */
const camAt = (x: number, z: number, heading: number, want: number) => {
  const inside = insideCafe(x, z);
  const { d, swing } = cameraPlace(x, z, heading, want, free(inside), solid(inside));
  const cx = x - Math.sin(heading + swing) * d, cz = z - Math.cos(heading + swing) * d;
  let blockedView = false;
  for (let t = 0.02; t <= 1; t += 0.02) if (cafeCameraSolid(x + (cx - x) * t, z + (cz - z) * t, inside)) blockedView = true;
  return { d, x: cx, z: cz, inside, blockedView };
};

describe('follow camera', () => {
  it('stays the full distance behind in the open', () => {
    expect(cameraBack(0, 0, 0, 7, () => true)).toBeCloseTo(7);
  });

  it('comes in at once and eases back out', () => {
    expect(easeBack(7, 2, 0.016)).toBe(2);
    const out = easeBack(2, 7, 0.016);
    expect(out).toBeGreaterThan(2);
    expect(out).toBeLessThan(7);
  });

  it('never goes inside the café from outside, at any heading', () => {
    // standing as close to each wall as the avatar can (0.45 m), turning a full circle
    const g = 0.46;
    const spots = [
      { x: centre.x, z: IC_OUTER.maxZ + g }, { x: centre.x, z: IC_OUTER.minZ - g },
      { x: IC_OUTER.minX - g, z: centre.z }, { x: IC_OUTER.minX - g, z: IC_OUTER.maxZ + g },
    ];
    for (const s of spots) {
      for (let h = 0; h < Math.PI * 2; h += Math.PI / 18) {
        const c = camAt(s.x, s.z, h, 7);
        expect(c.inside).toBe(false);
        expect(cafeCameraFree(c.x, c.z, false)).toBe(true);
        expect(c.blockedView).toBe(false);   // never looking at you through the building
      }
    }
  });

  it('stays inside the room from inside, at any heading, so the view is a real one under the ceiling', () => {
    const spots = [{ x: centre.x, z: centre.z }, { x: IC_OUTER.minX + 1.2, z: IC_OUTER.minZ + 1.2 }, { x: IC_OUTER.maxX - 1.2, z: IC_OUTER.maxZ - 1.2 }];
    for (const s of spots) {
      for (let h = 0; h < Math.PI * 2; h += Math.PI / 18) {
        const c = camAt(s.x, s.z, h, 3);
        expect(c.inside).toBe(true);
        expect(cafeCameraFree(c.x, c.z, true)).toBe(true);
        expect(insideCafe(c.x, c.z)).toBe(true);
        expect(c.blockedView).toBe(false);
      }
    }
  });

  it('with your back to a wall outside, swings round to the side and keeps a real distance', () => {
    const walls = [
      { x: centre.x, z: IC_OUTER.minZ - 0.46, heading: Math.PI }, { x: centre.x + 3, z: IC_OUTER.maxZ + 0.46, heading: 0 },
      { x: IC_OUTER.minX - 0.46, z: centre.z, heading: -Math.PI / 2 },
    ];
    for (const w of walls) {
      const c = camAt(w.x, w.z, w.heading, 7);
      expect(c.d).toBeGreaterThanOrEqual(4.2);
      expect(cafeCameraFree(c.x, c.z, false)).toBe(true);
      expect(c.blockedView).toBe(false);
    }
  });

  it('keeps a useful distance in the middle of the room', () => {
    expect(camAt(centre.x, centre.z, 0, 3).d).toBeGreaterThan(2.5);
  });
});

describe('heights for real adults', () => {
  it('the player is a typical adult height', () => {
    expect(AVATAR_HEIGHT).toBeGreaterThanOrEqual(1.6);
    expect(AVATAR_HEIGHT).toBeLessThanOrEqual(1.8);
  });

  it('every door clears a tall adult with room to spare', () => {
    for (const door of Object.values(IC.doors)) expect(door.height).toBeGreaterThanOrEqual(TALL_ADULT + 0.3);
    expect(IC.doors.main.height).toBeGreaterThanOrEqual(TALL_ADULT + 0.5);
  });
});
