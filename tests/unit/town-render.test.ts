import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assignSlots, LightDirector, rankSources } from '../../src/world/town/lightDirector';
import { countTransmission, prepareLibraryProp } from '../../src/world/town/prepareLibraryProp';
import { drawDetail } from '../../src/world/town/dressing';

describe('light director (V04)', () => {
  it('ranks the nearest sources, far-reaching ones first among equals', () => {
    const s = [{ x: 0, y: 0, z: 30, distance: 8 }, { x: 0, y: 0, z: 5, distance: 8 }, { x: 0, y: 0, z: 10, distance: 30 }, { x: 0, y: 0, z: 6, distance: 8 }];
    expect(rankSources(s, 0, 0, 0, 2)).toEqual([2, 1]);
    expect(rankSources(s, 0, 0, 0, 10)).toHaveLength(4);
  });

  it('keeps lights in their slots and fills free ones', () => {
    expect(assignSlots([-1, -1, -1], [5, 7])).toEqual([5, 7, -1]);
    expect(assignSlots([5, 7, -1], [7, 9])).toEqual([9, 7, -1]);
    expect(assignSlots([5, 7, 9], [9, 5, 7])).toEqual([5, 7, 9]);
  });

  it('takes the town lights out of rendering and keeps a fixed pool', () => {
    const root = new THREE.Group();
    const a = new THREE.PointLight('#ff0000', 3, 5), b = new THREE.PointLight('#00ff00', 4, 5);
    a.position.set(1, 0, 0); b.position.set(50, 0, 0);
    root.add(a, b);
    const d = new LightDirector(1);
    root.add(...d.pool);
    d.collect(root);
    expect(a.layers.mask).toBe(0);
    expect(d.pool[0].layers.mask).not.toBe(0);
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 30; i++) d.update(cam, 0.1);
    expect(d.pool[0].color.getHexString()).toBe('ff0000');
    expect(d.pool[0].intensity).toBeCloseTo(3);
    a.visible = false; // its venue hides it: the pool moves to the other light
    for (let i = 0; i < 30; i++) d.update(cam, 0.1);
    expect(d.pool[0].color.getHexString()).toBe('00ff00');
  });

  it('keeps a light marked alwaysSource even while its venue culls the group it is in (Chitthi Ghar at 24 m)', () => {
    const root = new THREE.Group(), interior = new THREE.Group();
    const a = new THREE.PointLight('#ff0000', 3, 5);
    a.userData.alwaysSource = true;
    interior.add(a); root.add(interior);
    const d = new LightDirector(1);
    root.add(...d.pool);
    d.collect(root);
    interior.visible = false;
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 30; i++) d.update(cam, 0.1);
    expect(d.pool[0].intensity).toBeCloseTo(3);
  });
});

describe('venue detail culling', () => {
  it('draws everything near, only large parts far away', () => {
    expect(drawDetail(0.3, 5)).toBe(true);
    expect(drawDetail(0.3, 20)).toBe(false);
    expect(drawDetail(1.5, 20)).toBe(true);
    expect(drawDetail(1.5, 40)).toBe(false);
    expect(drawDetail(6, 200)).toBe(true);
  });
});

describe('prepareLibraryProp (town wrapper over the shared library helper)', () => {
  it('replaces transmission glass with transparent standard glass', () => {
    const glass = new THREE.MeshPhysicalMaterial({ transmission: 1, color: '#ddeeff' });
    const plain = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), glass), new THREE.Mesh(new THREE.BoxGeometry(), [plain, glass]));
    expect(countTransmission(root)).toBe(2);
    expect(prepareLibraryProp({ scene: root })).toBe(2);
    expect(countTransmission(root)).toBe(0);
    const m = (root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(m.isMeshStandardMaterial && !(m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial).toBe(true);
    expect(m.transparent).toBe(true);
    expect(((root.children[1] as THREE.Mesh).material as THREE.Material[])[0]).toBe(plain);
    expect(((root.children[1] as THREE.Mesh).material as THREE.Material[])[1]).toBe(m); // one stand-in per source material
  });
});

describe('Kashmiri hall adapter (data contract)', () => {
  it('nav shapes become venue-frame colliders: Blender y is -z, overhead and camera-only shapes do not stop walkers', async () => {
    const { navToColliders, lampSources, KASHMIRI_NATIVE } = await import('../../src/world/town/kashmiri');
    const nav = {
      boxes: [{ x0: -7.2, x1: -1.9, y0: -5.81, y1: -5.43, z0: 0, z1: 0.85 }],
      circles: [{ x: -1.78, y: -5.55, r: 0.26, z0: 0, z1: 3.4 }, { x: 0, y: 2, r: 0.2, z0: 2.4, z1: 2.9 }],
      camera: [{ x0: -7.6, x1: -6.55, y0: -5.8, y1: 5.4, z0: 2.45, z1: 3.0 }],
      bounds: { x0: -7.5, x1: 7.5, y0: -8, y1: 15 }, spawn: { x: 0, y: -7.2 }, doorY: 5.6,
    };
    const { boxes, circles } = navToColliders(nav);
    expect(boxes[0].z).toBeCloseTo(5.62);
    expect(boxes[0].cameraOnly).toBe(false);
    expect(boxes.filter((b) => b.cameraOnly)).toHaveLength(3);
    expect(circles).toEqual([{ x: -1.78, z: 5.55, r: 0.26 }]); // the hanging lantern is not a walker obstacle
    const lamps = lampSources([{ p: [0, 2.5, -4.85], color: [1, 0.58, 0.25], power: 25 }]);
    expect(lamps[0].z).toBe(-4.85);
    expect(lamps[0].intensity).toBeGreaterThan(0);
    // the contract puts the entrance arch (three.js z = +5.55) on the layout's arch, 18.3 m south of the hall centre
    expect(5.55 - KASHMIRI_NATIVE.z).toBeCloseTo(18.3);
  });
});
