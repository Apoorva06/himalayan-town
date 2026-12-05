import { useEffect, useMemo } from 'react';
import { DYNAMIC } from '../../../physics/collision';
import { AVATAR_HEIGHT } from '../../../player/avatarSize';
import { toWorld } from '../../config/mountainTable';
import { MT } from '../../config/mountainTable';
import { Kit } from './kit';

/**
 * Test-only (?test=1&crowd=1): 22 seated adults and six standing visitors, at true size, to check the café's real-world
 * dimensions and spacing in screenshots. Not a character system: simple figures, no animation.
 * Adult proportions: standing height 1.72 m, sitting height about 0.88 m above the seat, shoulders 0.42 m.
 */
const SEAT_HEIGHT = { chair: 0.46, stool: 0.46, bench: 0.5, armchair: 0.44, cushion: 0.18 } as const;
/** Seated adult with their seat, as an obstacle for walking (the same sizes as the plan checks). */
const OCCUPANT = { chair: 0.36, cushion: 0.36, bench: 0.3, stool: 0.32, armchair: 0.44 } as const;
const S = AVATAR_HEIGHT / 1.72; // figures drawn for 1.72 m, scaled to the town avatar
const CLOTHES = ['#7a3a32', '#33476a', '#4f6b4a', '#8a6a3a', '#5a4a6a', '#3a5a6a', '#9a5a3a', '#6a6a6a'];
const SKIN = ['#c99a78', '#a87a5a', '#8a5a3e', '#e0b898', '#6e4a32'];
// standing places checked free with every seat taken (tools/cafe/mountain_table_plan.py)
const STANDING: [number, number, number][] = [[1.0, 2.6, 1.2], [1.7, 3.6, 0.4], [2.9, 3.3, -1.0], [4.8, 3.6, 2.6], [7.2, 4.95, 0.3], [2.9, 4.7, 2.2]];

export function Crowd() {
  // the crowd is solid while it is shown, so walking round occupied tables can be tried for real
  useEffect(() => {
    const people = [...MT.seats.map((s) => ({ ...toWorld(s.x, s.z), r: OCCUPANT[s.kind] })), ...STANDING.map(([X, Z]) => ({ ...toWorld(X, Z), r: 0.25 }))];
    DYNAMIC.push(...people);
    return () => { DYNAMIC.splice(0, DYNAMIC.length); };
  }, []);
  const geometry = useMemo(() => {
    const k = new Kit();
    const place = (X: number, Z: number) => ({ x: X - MT.interior.w / 2, z: Z - MT.interior.d / 2 });
    let n = 0;
    const colours = () => ({ c: CLOTHES[n % CLOTHES.length], s: SKIN[n++ % SKIN.length] });
    for (const s of MT.seats) {
      const p = place(s.x, s.z), h = SEAT_HEIGHT[s.kind] + 0.05, { c, s: skin } = colours();
      k.at(p.x, 0, p.z, s.facing, () => {
        const hips = h + 0.07;
        if (s.kind === 'cushion') k.box('figure', 0, hips + 0.02, 0.06, 0.5, 0.14, 0.36, { color: '#3a3a44' }); // crossed legs
        else {
          for (const side of [-1, 1]) {
            k.box('figure', side * 0.1, hips, 0.17, 0.14, 0.13, 0.44, { color: '#3a3a44' }); // thigh
            k.box('figure', side * 0.1, h / 2, 0.38, 0.12, h, 0.12, { color: '#3a3a44' }); // shin
          }
        }
        k.box('figure', 0, hips + 0.3, -0.06, 0.42, 0.52, 0.24, { color: c }); // torso
        for (const side of [-1, 1]) k.box('figure', side * 0.24, hips + 0.32, 0.08, 0.09, 0.09, 0.32, { color: c, rx: 0.4 }); // forearms
        k.sphere('figure', 0, hips + 0.68, -0.04, 0.11, { color: skin });
      });
    }
    for (const [X, Z, ry] of STANDING) {
      const p = place(X, Z), { c, s: skin } = colours();
      k.at(p.x, 0, p.z, ry, () => {
        for (const side of [-1, 1]) k.box('figure', side * 0.1, 0.44, 0, 0.14, 0.88, 0.16, { color: '#3a3a44' });
        k.box('figure', 0, 1.15, 0, 0.42, 0.56, 0.24, { color: c });
        for (const side of [-1, 1]) k.box('figure', side * 0.26, 1.1, 0, 0.09, 0.58, 0.09, { color: c });
        k.sphere('figure', 0, 1.6, 0, 0.11, { color: skin });
      });
    }
    return k.build().get('static')!.get('figure')!;
  }, []);
  return (
    <mesh geometry={geometry} name="test-crowd" scale={[1, S, 1]}>
      <meshStandardMaterial vertexColors roughness={0.9} emissive="#201409" emissiveIntensity={0.3} />
    </mesh>
  );
}
