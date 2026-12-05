/**
 * Placement-tool overlays (dev only, ?town=new&edit=1): the protected view corridors as faint bands on the ground (red when
 * a building stands in one), each commercial building tinted by how many walkers see its front, and the suggested
 * arrangement's companion data (gathering pockets, tree slots, the stream's course, trails, terrace levels, retaining walls)
 * as simple markers. Everything is drawn from data; nothing here is built.
 */
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import extrasData from '../../config/townProposalExtras.json';
import { useTown, type Variant } from '../store';
import { RULES, corners, corridorIntrusions, samplePoints, visibilityScores } from '../rules';
import { ribbon } from '../dressing';
import { GROUNDS, corridorsOf, useGround } from '../ground';

/** The suggested arrangement's companion data (townProposalExtras.json, from tools/layout/rev2_proposal.py). */
interface ProposalExtras {
  pockets: { id: string; x: number; z: number; r: number }[];
  stream: [number, number][];
  trails: { points: number[][] }[];
  walls: { line: [[number, number], [number, number]]; height: number }[];
  terraces: { kind: string; centre?: [number, number]; size?: [number, number] }[];
  trees: { kind: string; x: number; z: number }[];
}
const extras = extrasData as unknown as ProposalExtras;

export interface OverlayFlags { corridors: boolean; visibility: boolean; proposal: boolean }

/** Walking points per ground (route points every 2 m and the square), computed once each. */
const SAMPLES: Partial<Record<Variant, ReturnType<typeof samplePoints>>> = {};
const samplesOf = (v: Variant) => (SAMPLES[v] ??= samplePoints(GROUNDS[v].paths, GROUNDS[v].square.outline));

/** Corridor intrusions and visibility scores for the buildings shown on the ground shown, recomputed when they move. */
export function useRuleState() {
  const version = useTown((s) => s.version);
  const ground = useTown((s) => s.ground);
  return useMemo(() => {
    const b = useTown.getState().buildings;
    return { intrusions: corridorIntrusions(b, corridorsOf(GROUNDS[ground])), scores: visibilityScores(b, samplesOf(ground)) };
  }, [version, ground]); // eslint-disable-line react-hooks/exhaustive-deps
}

const flat = (geo: THREE.BufferGeometry, y: number) => { geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0); return geo; };

function Corridors() {
  const { intrusions } = useRuleState();
  const g = useGround();
  const parts = useMemo(() => corridorsOf(g).map((c) => {
    if (c.kind === 'disc') return { c, geo: flat(new THREE.CircleGeometry(c.r, 48), 0).translate(c.centre[0], 0.07, c.centre[1]) };
    const r = ribbon([c.from, c.to], c.width, 0.07);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(r.positions, 3));
    g.setIndex(r.index);
    return { c, geo: g };
  }), [g]);
  return (
    <group name="overlay-corridors">
      {parts.map(({ c, geo }) => (
        <mesh key={c.id} geometry={geo} renderOrder={5}>
          <meshBasicMaterial color={intrusions[c.id]?.length ? '#ff3b30' : c.colour} transparent opacity={intrusions[c.id]?.length ? 0.45 : 0.22} depthWrite={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Red (seldom seen) through amber to green (seen from a third of the walking points or more). */
export const scoreColour = (v: number) => new THREE.Color().setHSL(Math.min(1, v / 0.33) * 0.33, 0.85, 0.5);

function Visibility() {
  const { scores } = useRuleState();
  const buildings = useTown((s) => s.buildings);
  return (
    <group name="overlay-visibility">
      {RULES.commercial.map((id) => {
        const b = buildings.find((x) => x.id === id);
        if (!b) return null;
        const pts = corners(b, 0.6);
        const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
        const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, 0.09, 0);
        return (
          <mesh key={id} geometry={geo} renderOrder={6}>
            <meshBasicMaterial color={scoreColour(scores[id] ?? 0)} transparent opacity={0.55} depthWrite={false} fog={false} />
          </mesh>
        );
      })}
    </group>
  );
}

function ProposalData() {
  const items = useMemo(() => {
    const out: THREE.Object3D[] = [];
    const line = (pts: number[][], colour: string, y = 0.1) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, y, z)));
      out.push(new THREE.Line(g, new THREE.LineBasicMaterial({ color: colour, fog: false })));
    };
    for (const p of extras.pockets) {
      const ring = flat(new THREE.RingGeometry(p.r - 0.15, p.r, 40), 0.08).translate(p.x, 0, p.z);
      out.push(new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#ffb24a', transparent: true, opacity: 0.8, depthWrite: false, fog: false })));
    }
    const s = ribbon(extras.stream as [number, number][], 1.8, 0.06);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(s.positions, 3)); sg.setIndex(s.index);
    out.push(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#6fa8dc', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    for (const t of extras.trails) line(t.points, '#c9a66b', 0.12);
    for (const w of extras.walls) {
      const [[ax, az], [bx, bz]] = w.line;
      const len = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, w.height, 0.35), new THREE.MeshBasicMaterial({ color: '#8a7a68', transparent: true, opacity: 0.7, fog: false }));
      m.position.set((ax + bx) / 2, w.height / 2, (az + bz) / 2);
      m.rotation.y = -Math.atan2(bz - az, bx - ax);
      out.push(m);
    }
    for (const t of extras.terraces) {
      if (t.kind !== 'terrace' || !t.centre || !t.size) continue;
      const [cx, cz] = t.centre, [w, d] = t.size;
      line([[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2], [cx - w / 2, cz - d / 2]], '#d7d0ff', 0.11);
    }
    const colours: Record<string, string> = { deodar: '#3f7a5a', chinar: '#c46a2f', harsingar: '#f0b040', apple: '#8fb04a', snowy_shrub: '#cfe0d8' };
    const cone = new THREE.ConeGeometry(0.6, 2.2, 6).translate(0, 1.1, 0);
    for (const kind of Object.keys(colours)) {
      const list = extras.trees.filter((t) => t.kind === kind);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ color: colours[kind], transparent: true, opacity: 0.7, fog: false }), list.length);
      list.forEach((t, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(t.x, 0, t.z)));
      mesh.computeBoundingSphere();
      out.push(mesh);
    }
    out.forEach((o) => { o.renderOrder = 7; });
    return out;
  }, []);
  return <group name="overlay-proposal">{items.map((o, i) => <primitive key={i} object={o} />)}</group>;
}

/** Overlay switches live outside React state so the panel and the canvas share them. */
const START = new Set((new URLSearchParams(window.location.search).get('overlays') ?? '').split(','));
/** ?overlays=corridors,visibility,proposal turns them on at the start (review links, screenshots). */
export const overlayFlags: OverlayFlags = { corridors: START.has('corridors'), visibility: START.has('visibility'), proposal: START.has('proposal') };
const listeners = new Set<() => void>();
export function setOverlay(k: keyof OverlayFlags, v: boolean) { overlayFlags[k] = v; listeners.forEach((l) => l()); }
export function useOverlayFlags(): OverlayFlags {
  const [, bump] = useState(0);
  useEffect(() => { const l = () => bump((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return overlayFlags;
}

export function Overlays() {
  const f = useOverlayFlags();
  return (
    <>
      {f.corridors && <Corridors />}
      {f.visibility && <Visibility />}
      {f.proposal && <ProposalData />}
    </>
  );
}
