/**
 * The square's two trees in the town (V04 rev 2): the Christmas fir at the centre of the square and the wishing cherry
 * beside the main stage. Both come from the shared vegetation library (hero items xmasfir_hero and wishcherry_hero, loaded
 * once for the town), use the town's light (dusk, twilight, night from the town store), its shared event bus (wish.tie,
 * wish.bloom, closing.glow, ritual.tieHere) and its light director (the fir's one optional pool light is a data source,
 * never a new three.js light). Colliders are registered through the town's landmark circles (squareTreeCircles).
 */
import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { townBus } from '../../events/bus';
import { Board } from '../../ritual/Board';
import { wishUniforms } from '../../ritual/wishes';
import { setStones } from './treeGround';
import type { Circle } from '../../physics/collision';
import { useTown, type Light } from '../town/store';
import type { LightDirector } from '../town/lightDirector';
import { loadVegetation, type VegLibrary } from '../vegetation/library/loader';
import { vegUniforms } from '../vegetation/library/material';
import { forestUniforms } from './heroFoliage';
import { namedAnchors, WISH } from './wishingTree/layout';
import { WishingTree as WishingTreeObject } from './wishingTree/WishingTree';
import { lightUniforms } from './xmasTree/lights';
import { XMAS } from './xmasTree/layout';
import { craftUniforms, XmasTree } from './xmasTree/XmasTree';
import type { Vec3 } from '../../ritual/logic';
import { boardLines, useWishes } from '../town/ritualTown';

/** The trees' own glow per town light (the same values the ?tree=1 preview uses; no real light involved). */
const SKY: Record<Light, { glow: number; warm: number; pane: number; wish: number; forest: number }> = {
  dusk: { glow: 0.6, warm: 0.1, pane: 1.4, wish: 0.75, forest: 0.35 },
  twilight: { glow: 0.9, warm: 0.24, pane: 2.2, wish: 1.05, forest: 0.45 },
  night: { glow: 1.0, warm: 0.32, pane: 2.8, wish: 1.25, forest: 0.55 },
};

let libPromise: Promise<VegLibrary> | null = null;
/** The two hero trees from the shared vegetation library, loaded once for the town. */
export function loadSquareVegetation(gl: THREE.WebGLRenderer): Promise<VegLibrary> {
  libPromise ??= loadVegetation(gl, ['xmasfir', 'wishcherry']);
  return libPromise;
}
function useSquareVegetation(): VegLibrary | null {
  const gl = useThree((s) => s.gl);
  const [lib, setLib] = useState<VegLibrary | null>(null);
  useEffect(() => { let alive = true; void loadSquareVegetation(gl).then((l) => { if (alive) setLib(l); }); return () => { alive = false; }; }, [gl]);
  return lib;
}

/** The closing ceremony, shared by both trees: started and ended by closing.glow on the town bus. */
const ceremony = { at: null as number | null, clock: 0 };
townBus.on('closing.glow', (e) => {
  const d = e.data as { active?: boolean } | undefined;
  ceremony.at = d?.active === false ? null : ceremony.clock + 0.2;
});

function useTreeLight(apply: (l: Light) => void) {
  const light = useTown((s) => s.light);
  useEffect(() => apply(light), [light, apply]);
}

/** Point-size scale of the glow layer (world metres to pixels) for the current camera and canvas. */
function useGlowScale() {
  const { size, gl, camera } = useThree();
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    lightUniforms.uPx.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(persp.fov ?? 50) / 2));
  }, [size, gl, camera]);
}

// ---------------------------------------------------------------- the Christmas fir

export function TownChristmasTree({ position, director }: { position: [number, number, number]; director?: LightDirector }) {
  const lib = useSquareVegetation();
  const gl = useThree((s) => s.gl);
  const tree = useMemo(() => (lib ? new XmasTree(lib, { density: 'normal', tier: 'high' }) : null), [lib]);
  useEffect(() => () => tree?.dispose(), [tree]);
  useGlowScale();
  useTreeLight((l) => {
    const s = SKY[l];
    lightUniforms.uIntensity.value = s.glow;
    // steady fairy lights in the town (stabilisation, 7 Dec 2026: the user's acceptance test is that nothing blinks while
    // standing still; the twinkle read as blinking among the needles). The playground keeps its twinkle switch.
    lightUniforms.uTwinkle.value = 0;
    craftUniforms.uWarm.value = s.warm;
    craftUniforms.uPaneGlow.value = s.pane;
    forestUniforms.uForestKeep.value = s.forest;
    tree?.applyFakeGlow(s.glow * 1.1);
  });
  useEffect(() => {
    if (!tree) return;
    tree.group.position.set(...position);
    tree.applyFakeGlow(SKY[useTown.getState().light].glow * 1.1);
    // the one optional pool light: a data source for the town's light director (the pool size never changes)
    const L = XMAS.lightSource;
    director?.setVirtual('xmas-tree', [{ x: position[0] + L.position[0], y: L.position[1], z: position[2] + L.position[2],
      color: new THREE.Color(L.color), intensity: L.intensity, distance: L.distance, decay: L.decay }]);
    return () => director?.setVirtual('xmas-tree', []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, position[0], position[1], position[2], director]);
  useFrame((state) => {
    ceremony.clock = state.clock.elapsedTime;
    tree?.update(state.camera, gl, ceremony.clock, ceremony.at);
  });
  return tree ? <primitive object={tree.group} /> : null;
}

// ---------------------------------------------------------------- the wishing cherry

interface WishingTreeProps {
  slot: { id: string; x: number; z: number; height: number; crown: number };
  ring: { id: string; centre: [number, number]; r: number };
  board: { id: string; x: number; z: number; rot: number; label: string };
}

/** The wishing tree's facing: its front (the arrival spot, the carved board) turned towards the square's centre. */
export function wishingFacing(slot: { x: number; z: number }, centre: [number, number]): number {
  return Math.atan2(centre[0] - slot.x, centre[1] - slot.z);
}

/** Town-wide state the walkthrough and the dev tools read (window.__squareTrees). */
export const squareTrees = { wishing: null as WishingTreeObject | null, fir: null as XmasTree | null };

export function TownWishingTree({ slot, centre }: WishingTreeProps & { centre: [number, number] }) {
  const lib = useSquareVegetation();
  const gl = useThree((s) => s.gl);
  const tree = useMemo(() => (lib ? new WishingTreeObject(lib) : null), [lib]);
  const facing = wishingFacing(slot, centre);
  useEffect(() => () => tree?.dispose(), [tree]);
  useTreeLight((l) => { wishUniforms.uGlow.value = SKY[l].wish; }); // the ritual's per-sky glow strength
  useEffect(() => {
    if (!tree) return;
    tree.group.position.set(slot.x, 0, slot.z);
    tree.group.rotation.y = facing;
    tree.setWishes(XMAS_TOWN_WISHES + useWishes.getState().kept.length); // the samples and the wishes tied in this browser
    squareTrees.wishing = tree;
    return () => { squareTrees.wishing = null; };
  }, [tree, slot.x, slot.z, facing]);
  useFrame((state) => tree?.update(state.camera, gl, state.clock.elapsedTime, ceremony.at));
  // the ritual's own "Wishes from the town" board, beside the tree (its spot from the tree's anchors)
  const b = namedAnchors([slot.x, 0, slot.z], facing).find((a) => a.id === 'wishes_board')!;
  const kept = useWishes((s) => s.kept);
  const lines = useMemo(() => boardLines(kept), [kept]);
  return (
    <>
      {tree && <primitive object={tree.group} />}
      <Board at={b.position as Vec3} facing={b.facing ?? 0} lines={lines} pinned={0} glow={1} />
    </>
  );
}
/** Wishes already on the tree when the town opens (sample state until wishes persist, RIT-12). */
const XMAS_TOWN_WISHES = 60;

/**
 * Colliders for the town's shared collision world (pure): the fir (trunk, set stones, gifts and lanterns under the lowest
 * boughs) as one circle, and the cherry's trunk, each set stone and the board's posts as small circles. The ribbon ring and
 * the space round both trees stay walkable.
 */
export function squareTreeCircles(fir: [number, number], wishing: { x: number; z: number } | null, centre: [number, number]): Circle[] {
  const G = WISH.ground, wishingStones = setStones(G.stones, G.stoneRing[0], G.stoneRing[1], 9); // the same stones the tree sets
  const out: Circle[] = [{ x: fir[0], z: fir[1], r: XMAS.squareFit.collisionRadius }];
  if (wishing) {
    const f = wishingFacing(wishing, centre), c = Math.cos(f), s = Math.sin(f);
    const w = (x: number, z: number) => ({ x: wishing.x + x * c + z * s, z: wishing.z - x * s + z * c });
    out.push({ ...w(0, 0), r: WISH.squareFit.collisionRadius });
    for (const st of wishingStones) out.push({ ...w(st.position[0], st.position[2]), r: Math.max(st.size[0], st.size[2]) * 0.45 });
    const b = namedAnchors([wishing.x, 0, wishing.z], f).find((a) => a.id === 'wishes_board')!;
    for (const k of [-0.75, 0.75]) out.push({ x: b.position[0] + Math.cos(b.facing ?? 0) * k, z: b.position[2] - Math.sin(b.facing ?? 0) * k, r: 0.12 });
  }
  return out;
}

if (typeof window !== 'undefined') {
  (window as unknown as { __squareTrees: unknown }).__squareTrees = {
    state: squareTrees,
    ceremony: (on = true) => townBus.emit('closing.glow', { origin: 'local', data: { at: ceremony.clock, active: on } }),
    tieHere: (visitor: Vec3, text = '') => squareTrees.wishing?.tieHere(visitor, text),
    snow: (v: number) => { vegUniforms.uSnow.value = v; },
  };
}
