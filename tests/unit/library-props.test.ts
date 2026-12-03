import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { prepareLibraryProp } from '../../src/materials/props';

// A prop as GLTFLoader builds it from KHR_materials_transmission: a MeshPhysicalMaterial with transmission > 0.
function lantern() {
  const glass = new THREE.MeshPhysicalMaterial({ name: 'Lantern_01_brass', color: '#f2efe6', roughness: 0.05, transmission: 1, thickness: 0.01 });
  const brass = new THREE.MeshStandardMaterial({ name: 'brass', color: '#c09050', metalness: 1 });
  const root = new THREE.Group();
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1), glass);
  const second = new THREE.Mesh(new THREE.SphereGeometry(0.02), glass); // the same glass on another mesh
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05), [brass, glass]);
  root.add(chimney, second, base);
  return { root, chimney, second, base, glass, brass };
}

describe('prepareLibraryProp (town rules for library props)', () => {
  it('replaces transmission with plain transparency: no MeshPhysical transmission left anywhere', () => {
    const { root } = lantern();
    const report = prepareLibraryProp(root);
    expect(report.replacedTransmission).toEqual(['Lantern_01_brass']);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of [mesh.material].flat()) expect((m as THREE.MeshPhysicalMaterial).transmission ?? 0).toBe(0);
    });
  });

  it('keeps the look: same colour and roughness, transparent, no depth write, sensible opacity', () => {
    const { root, chimney } = lantern();
    prepareLibraryProp(root);
    const m = chimney.material as THREE.MeshStandardMaterial;
    expect(m).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect((m as unknown as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial).toBeFalsy();
    expect(m.color.getHexString()).toBe(new THREE.Color('#f2efe6').getHexString());
    expect(m.roughness).toBeCloseTo(0.05);
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.opacity).toBeGreaterThanOrEqual(0.15);
    expect(m.opacity).toBeLessThan(0.5);
  });

  it('shares one replacement per source material and leaves other materials untouched', () => {
    const { root, chimney, second, base, brass } = lantern();
    prepareLibraryProp(root);
    expect(chimney.material).toBe(second.material);
    const parts = base.material as THREE.Material[];
    expect(parts[0]).toBe(brass);
    expect(parts[1]).toBe(chimney.material);
  });

  it('lit lanterns: the glass picks up a faint warm glow; options can set the opacity', () => {
    const { root, chimney } = lantern();
    prepareLibraryProp(root, { litGlass: true, glassOpacity: 0.3 });
    const m = chimney.material as THREE.MeshStandardMaterial;
    expect(m.opacity).toBe(0.3);
    expect(m.emissiveIntensity).toBeGreaterThan(0);
    expect(m.emissive.r).toBeGreaterThan(m.emissive.b);
  });

  it('a prop without transmission is returned unchanged', () => {
    const brass = new THREE.MeshStandardMaterial({ name: 'brass' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), brass);
    expect(prepareLibraryProp(mesh).replacedTransmission).toEqual([]);
    expect(mesh.material).toBe(brass);
  });
});
