import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VENUE_DETAIL } from '../config/venueDetail';
import { roomAt } from '../cameraSpaces';
import { player } from '../../player/input';
import { PARAMS, TEST } from '../../app/testMode';
import { START, distanceToBox, stepDetail, type DetailState } from './detailLevel';

/** A lit-window card, in the venue group's own frame: centre, size, and the direction it faces (ry 0 = facing +z, outwards). */
export interface WindowCard { x: number; y: number; z: number; w: number; h: number; ry: number }

/** The current detail level of every venue (read by tests and the measuring scripts; nothing in the app depends on it). */
export const DETAIL: Record<string, DetailState> = {};
if (TEST) (window as unknown as { __venueDetail?: typeof DETAIL }).__venueDetail = DETAIL;
/** ?detail=full or ?detail=low fixes every venue's level (for before/after measurements from the same spot). */
const FORCE = PARAMS.get('detail');

function gradient(bottom: string, top: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d')!, grad = g.createLinearGradient(0, 64, 0, 0);
  grad.addColorStop(0, bottom); grad.addColorStop(1, top);
  g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Town-wide far-away low detail for a venue's interior (config: src/world/config/venueDetail.ts; logic: detailLevel.ts).
 *
 * Put everything that is only inside the building in `children`: furniture, props, lamps, boards, floor decals, and later
 * the people sitting inside (avatars placed here are hidden with the room, but their seats and game state are not touched:
 * this only sets `visible`). Keep outside it: walls, roof, porch, signs, outdoor lanterns and the lights.
 */
export function VenueDetail({ id, cards, children }: { id: string; cards: WindowCard[]; children: ReactNode }) {
  const cfg = VENUE_DETAIL[id];
  const interior = useRef<THREE.Group>(null);
  const cover = useRef<THREE.Mesh>(null);
  const state = useRef<DetailState>(START);
  const frame = useRef<THREE.Object3D | null | undefined>(undefined);
  // all the cards in one mesh: one draw call however many windows
  const geometry = useMemo(() => cards.length === 0 ? null : mergeGeometries(cards.map((c) => {
    const g = new THREE.PlaneGeometry(c.w, c.h);
    g.rotateY(c.ry);
    g.translate(c.x, c.y, c.z);
    return g;
  })), [cards]);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: gradient(cfg.card.bottom, cfg.card.top), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), [cfg]); // colours as measured on screen
  const here = useMemo(() => new THREE.Vector3(), []);
  // never a light inside: hiding one would change the number of lights every lit material in town is built for, and
  // three.js would rebuild all their shaders at that moment (a stall of seconds; International café session, 4 Dec 2026)
  useEffect(() => {
    const t = setTimeout(() => interior.current?.traverse((o) => {
      if ((o as THREE.Light).isLight) console.warn(`VenueDetail ${id}: a light is inside the hidden interior (${o.name || o.type}); keep lights outside it`);
    }), 3000);
    return () => clearTimeout(t);
  }, [id]);

  useFrame(({ camera }, dt) => {
    camera.getWorldPosition(here);
    // the box is in the venue's own (native) coordinates: measure from the camera brought into that frame, so the distance
    // is right wherever the town places the venue (stabilisation, 7 Dec 2026: in the suggested layout the Mountain Table
    // stands 17 m from where it was built, and its far detail measured from the old spot)
    // the frame the box is in: the town's carrier group of this venue (named venue-<id>), or the world in the original town
    if (frame.current === undefined && interior.current) {
      let o: THREE.Object3D | null = interior.current.parent;
      while (o && !o.name.startsWith('venue-')) o = o.parent;
      frame.current = o;
    }
    frame.current?.worldToLocal(here);
    const d = distanceToBox(here.x, here.z, cfg.box);
    const inside = roomAt(player.x, player.z)?.id === cfg.room || d === 0;
    let s = stepDetail(state.current, d, inside, cfg, Math.min(dt, 0.1));
    if (FORCE === 'full') s = { full: true, cover: 0, interior: true };
    else if (FORCE === 'low' && !inside) s = { full: false, cover: 1, interior: false };
    state.current = s;
    DETAIL[id] = s;
    if (interior.current) interior.current.visible = s.interior;
    if (cover.current) cover.current.visible = s.cover > 0;
    material.opacity = s.cover;
  });

  return (
    <>
      <group ref={interior} name={`${id}:interior`}>{children}</group>
      {geometry && <mesh ref={cover} name={`${id}:window-cards`} geometry={geometry} material={material} visible={false} renderOrder={3} />}
    </>
  );
}
