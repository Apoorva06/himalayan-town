/**
 * The three material kinds of V03 and the slots of the Kath-Kuni house they drive (pure data).
 * Future kinds (glass, carpet, fabric, metal, ceramic) are added by appending a MaterialKind here
 * and a builder in builders.ts; nothing else changes.
 */
import { createRegistry, type MaterialKind, type NumberParam } from './schema';

const n = (key: string, label: string, group: string, def: number, min = 0, max = 1, step = 0.01): NumberParam =>
  ({ key, label, group, type: 'number', min, max, step, default: def });

/** Texture sets in public/assets/textures (from tools/textures/textures.json). */
export const TEXTURES = {
  wood: [
    { value: 'timber-weathered', label: 'Weathered grey-brown' },
    { value: 'timber-dark', label: 'Dark aged timber' },
    { value: 'timber-honey', label: 'Warm honey timber' },
    { value: 'carved-wood', label: 'Fine-grain carved wood' },
  ],
  // the house models every stone and slate, so a plain rock surface is the default; the wall/roof
  // textures (with their own joints) double the pattern there and are offered for comparison
  stone: [
    { value: 'rock-surface', label: 'Plain rock surface' },
    { value: 'stone-rustic', label: 'Rustic dry-stone wall (has joints)' },
    { value: 'stone-grey', label: 'Grey stacked stone (has joints)' },
  ],
  slate: [
    { value: 'rock-surface', label: 'Cleft rock surface' },
    { value: 'slate-tiles', label: 'Irregular slate tiles (has joints)' },
  ],
};

export const WOOD: MaterialKind = {
  id: 'wood',
  label: 'Wood',
  params: [
    { key: 'texture', label: 'Base texture', group: 'Base', type: 'select', options: TEXTURES.wood, default: 'timber-weathered' },
    { key: 'color', label: 'Colour', group: 'Base', type: 'color', default: '#ffffff' },
    n('brightness', 'Brightness', 'Base', 1, 0.2, 2),
    n('saturation', 'Saturation', 'Base', 1, 0, 2),
    n('grainScale', 'Grain scale (m per tile)', 'Grain', 2, 0.25, 6, 0.05),
    n('grainAngle', 'Grain direction (°)', 'Grain', 0, -90, 90, 1),
    n('roughness', 'Roughness', 'Surface', 1, 0, 1.5),
    n('polish', 'Polish', 'Surface', 0),
    n('depth', 'Surface depth', 'Surface', 1, 0, 3),
    n('ageing', 'Ageing (silvering)', 'Wear', 0.2),
    n('cracks', 'Cracks', 'Wear', 0.25),
    n('knots', 'Knots', 'Wear', 0.2),
    n('scratches', 'Scratches', 'Wear', 0.1),
    n('moss', 'Moss', 'Weather', 0.05),
    n('moisture', 'Moisture', 'Weather', 0.1),
    n('fade', 'Faded edges (sun-bleached)', 'Weather', 0.15),
  ],
};

export const STONE: MaterialKind = {
  id: 'stone',
  label: 'Stone',
  params: [
    { key: 'texture', label: 'Texture', group: 'Base', type: 'select', options: TEXTURES.stone, default: 'rock-surface' },
    { key: 'color', label: 'Colour', group: 'Base', type: 'color', default: '#ffffff' },
    n('brightness', 'Brightness', 'Base', 1.3, 0.2, 2),
    n('scale', 'Scale (m per tile)', 'Surface', 2, 0.25, 6, 0.05),
    n('roughness', 'Roughness', 'Surface', 1, 0, 1.5),
    n('depth', 'Surface depth', 'Surface', 1, 0, 3),
    n('weathering', 'Weathering', 'Weather', 0.2),
    n('moss', 'Moss', 'Weather', 0.15),
    n('moisture', 'Moisture', 'Weather', 0.2),
  ],
};

export const SLATE: MaterialKind = {
  id: 'slate',
  label: 'Slate roof',
  params: [
    { key: 'texture', label: 'Texture', group: 'Base', type: 'select', options: TEXTURES.slate, default: 'rock-surface' },
    { key: 'color', label: 'Colour', group: 'Base', type: 'color', default: '#7d8590' },
    n('scale', 'Scale (m per tile)', 'Surface', 2, 0.25, 6, 0.05),
    n('depth', 'Surface depth', 'Surface', 1, 0, 3),
    n('roughness', 'Roughness', 'Surface', 1, 0, 1.5),
    n('weathering', 'Weathering', 'Weather', 0.2),
    // snow has its own settings (snow.ts) since 1 Dec 2026; old presets' slate snow is carried over there
  ],
};

export const KINDS = [WOOD, STONE, SLATE];
export const registry = createRegistry(KINDS);

/** A part of the house whose look the playground controls. gltfName = material name in the kit GLB. */
export interface Slot {
  id: string;
  label: string;
  kind: string;
  gltfName: string;
}

/** Order matters: it is the channel order of the distant versions' weights atlas (red, green, blue, alpha). */
export const SLOTS: Slot[] = [
  { id: 'timber', label: 'Timber beams', kind: 'wood', gltfName: 'deodar_dark' },
  { id: 'carved', label: 'Carved wood', kind: 'wood', gltfName: 'deodar_warm' },
  { id: 'stone', label: 'Stone', kind: 'stone', gltfName: 'stone' },
  { id: 'slate', label: 'Slate roof', kind: 'slate', gltfName: 'slate' },
];
