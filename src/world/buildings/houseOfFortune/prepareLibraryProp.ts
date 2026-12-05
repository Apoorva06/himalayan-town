import * as THREE from 'three';

/**
 * Local stand-in for the material library's prepareLibraryProp(gltf) (not merged yet; same name and behaviour, so this
 * file can be deleted and the import switched when it lands). For any glTF prop the venue loads later:
 * - glass with KHR_materials_transmission becomes plain transparent glass (transmission makes three.js render the whole
 *   scene a second time each frame);
 * - lantern glass, flames and bulbs get a warm emissive instead (glass = transparency + emissive);
 * - roughness is kept off the mirror end so props never look wet or plastic.
 * The venue itself is own-work geometry today and loads no glTF props, so nothing calls this yet.
 */
export function prepareLibraryProp<T extends { scene: THREE.Object3D }>(gltf: T, options: { lit?: boolean } = {}): T {
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    list.forEach((mat) => {
      const phys = mat as THREE.MeshPhysicalMaterial;
      if (phys.isMeshPhysicalMaterial && phys.transmission > 0) {
        phys.transmission = 0;
        phys.thickness = 0;
        phys.transparent = true;
        phys.opacity = Math.min(phys.opacity, 0.4);
        phys.depthWrite = false;
      }
      const std = mat as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.roughness = Math.max(std.roughness, 0.35);
        if (options.lit && (/glass|flame|candle|bulb|light/i.test(std.name) || std.transparent)) {
          std.emissive.set('#ffbf6e');
          std.emissiveIntensity = 0.9;
        }
      }
    });
  });
  return gltf;
}
