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

describe('prepareLibraryProp (local stand-in)', () => {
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
