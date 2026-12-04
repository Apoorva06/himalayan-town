import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Mithu: own-work stand-in for a rose-ringed parakeet (Psittacula krameri), at real size: about 40 cm from beak to tail
 * tip, of which the tail is about 22 cm. Male colouring: green, red hooked beak, black chin stripe and a black and rose
 * neck ring, a blue-tinged nape, a long tapering tail with blue-green centre feathers. Perched on its crossbar, never caged.
 * To be replaced by a CC-BY / CC0 model when the user downloads one (candidates in docs/fortune/MITHU_MODEL.md).
 * Idle: an occasional head tilt and blink (a few multiplications per frame; nothing when `animate` is false).
 * Local frame: feet at the origin, the bird faces +z.
 */
export function Mithu({ animate = true }: { animate?: boolean }) {
  const head = useRef<THREE.Group>(null);
  const lids = useRef<THREE.Mesh>(null);
  const parts = useMemo(() => {
    const ell = (rx: number, ry: number, rz: number, x: number, y: number, z: number, rotX = 0) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).rotateX(rotX).translate(x, y, z);
    const strip = (geos: THREE.BufferGeometry[]) => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }))!;
    // body: an upright, slightly forward-leaning egg; wings folded along the back; tail behind and down
    const body = strip([ell(0.045, 0.075, 0.05, 0, 0.075, 0.005, -0.35), ell(0.04, 0.03, 0.045, 0, 0.12, 0.02)]);
    const wings = strip([ell(0.022, 0.07, 0.045, -0.035, 0.08, -0.01, -0.5), ell(0.022, 0.07, 0.045, 0.035, 0.08, -0.01, -0.5)]);
    const tailGeo = (len: number, w: number, x: number, bend: number) => {
      const g = new THREE.ConeGeometry(w, len, 4, 1).rotateX(Math.PI).scale(1, 1, 0.25).translate(0, -len / 2, 0);
      return g.rotateX(0.45 + bend).translate(x, 0.04, -0.05);
    };
    const tail = strip([tailGeo(0.23, 0.016, 0, 0), tailGeo(0.17, 0.014, -0.008, 0.04), tailGeo(0.17, 0.014, 0.008, 0.04)]);
    const tailTip = strip([tailGeo(0.23, 0.0085, 0, 0).translate(0, -0.0005, -0.003)]);
    const headG = strip([ell(0.036, 0.034, 0.038, 0, 0, 0)]);
    const nape = strip([ell(0.03, 0.02, 0.026, 0, 0.01, -0.016)]);
    // hooked red beak: an upper mandible cone curving down, a small lower mandible
    const upper = new THREE.ConeGeometry(0.014, 0.034, 8).rotateX(Math.PI / 2 + 0.75).translate(0, -0.008, 0.042);
    const lower = new THREE.ConeGeometry(0.009, 0.016, 6).rotateX(Math.PI / 2 - 0.3).translate(0, -0.02, 0.035);
    const beak = strip([upper, lower]);
    const ring = strip([new THREE.TorusGeometry(0.036, 0.0035, 5, 20, Math.PI * 1.3).rotateX(Math.PI / 2 - 0.35).rotateY(Math.PI * 0.85).translate(0, -0.03, -0.004),
      new THREE.BoxGeometry(0.012, 0.016, 0.006).translate(0, -0.03, 0.036)]);
    const rose = strip([new THREE.TorusGeometry(0.037, 0.0025, 5, 20, Math.PI * 1.1).rotateX(Math.PI / 2 - 0.35).rotateY(Math.PI * 0.95).translate(0, -0.022, -0.008)]);
    const eyes = strip([ell(0.0065, 0.0065, 0.004, -0.031, 0.006, 0.014), ell(0.0065, 0.0065, 0.004, 0.031, 0.006, 0.014)]);
    const eyeRings = strip([new THREE.TorusGeometry(0.0072, 0.0016, 4, 12).rotateY(Math.PI / 2).translate(-0.0325, 0.006, 0.014), new THREE.TorusGeometry(0.0072, 0.0016, 4, 12).rotateY(Math.PI / 2).translate(0.0325, 0.006, 0.014)]);
    const feet = strip([-0.015, 0.015].flatMap((x) => [new THREE.CylinderGeometry(0.004, 0.004, 0.022, 5).translate(x, 0.011, 0.005),
      new THREE.CylinderGeometry(0.0035, 0.0035, 0.025, 5).rotateZ(Math.PI / 2).translate(x, 0.001, 0.008)]));
    const lid = strip([ell(0.0075, 0.0075, 0.005, -0.031, 0.006, 0.014), ell(0.0075, 0.0075, 0.005, 0.031, 0.006, 0.014)]);
    return { body, wings, tail, tailTip, headG, nape, beak, ring, rose, eyes, eyeRings, feet, lid };
  }, []);
  const m = useMemo(() => ({
    green: new THREE.MeshStandardMaterial({ color: '#5fae3c', roughness: 0.62, name: 'mithu_feather' }),
    wing: new THREE.MeshStandardMaterial({ color: '#3f8a2c', roughness: 0.6, name: 'mithu_wing' }),
    tail: new THREE.MeshStandardMaterial({ color: '#4f9a52', roughness: 0.55, name: 'mithu_tail' }),
    blue: new THREE.MeshStandardMaterial({ color: '#4f9ab0', roughness: 0.55, name: 'mithu_blue' }),
    beak: new THREE.MeshStandardMaterial({ color: '#c0261d', roughness: 0.35, name: 'mithu_beak' }),
    black: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4, name: 'mithu_black' }),
    rose: new THREE.MeshStandardMaterial({ color: '#e08aa5', roughness: 0.6, name: 'mithu_rose' }),
    eyeRing: new THREE.MeshStandardMaterial({ color: '#e2833a', roughness: 0.5, name: 'mithu_eye_ring' }),
    feet: new THREE.MeshStandardMaterial({ color: '#8a8780', roughness: 0.8, name: 'mithu_feet' }),
  }), []);
  const t = useRef(Math.random() * 10);
  useFrame((_, dt) => {
    if (!animate || !head.current) return;
    t.current += Math.min(dt, 0.05);
    const k = t.current;
    // tilt: rests most of the time, a curious tilt every few seconds
    const phase = (k % 6.5) / 6.5;
    const tilt = phase > 0.7 ? Math.sin(((phase - 0.7) / 0.3) * Math.PI) * 0.45 : 0;
    head.current.rotation.z = tilt;
    head.current.rotation.y = Math.sin(k * 0.4) * 0.25;
    if (lids.current) lids.current.visible = (k % 4.2) < 0.12;
  });
  return (
    <group name="mithu">
      <mesh geometry={parts.body} material={m.green} />
      <mesh geometry={parts.wings} material={m.wing} />
      <mesh geometry={parts.tail} material={m.tail} />
      <mesh geometry={parts.tailTip} material={m.blue} />
      <mesh geometry={parts.feet} material={m.feet} />
      <group ref={head} position={[0, 0.165, 0.025]}>
        <mesh geometry={parts.headG} material={m.green} />
        <mesh geometry={parts.nape} material={m.blue} />
        <mesh geometry={parts.beak} material={m.beak} />
        <mesh geometry={parts.ring} material={m.black} />
        <mesh geometry={parts.rose} material={m.rose} />
        <mesh geometry={parts.eyes} material={m.black} />
        <mesh geometry={parts.eyeRings} material={m.eyeRing} />
        <mesh ref={lids} geometry={parts.lid} material={m.green} visible={false} />
      </group>
    </group>
  );
}
