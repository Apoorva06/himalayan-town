import { Ground } from './terrain/Ground';
import { Mountains } from './terrain/Mountains';
import { Entrance } from './landmarks/Entrance';
import { Shop } from './buildings/Shop';
import { House } from './buildings/House';
import { MountainTable } from './buildings/mountainTable/MountainTable';
import { InternationalCafe } from './buildings/internationalCafe/InternationalCafe';
import { ChristmasTree } from './landmarks/ChristmasTree';
import { Stage } from './landmarks/Stage';
import { StringLights } from './landmarks/StringLights';
import { Bonfire } from './landmarks/Bonfire';
import { Spring } from './landmarks/Spring';
import type { ReactNode } from 'react';
import { Forest } from './vegetation/Forest';
import { Falling } from './weather/Falling';
import { Label } from './Label';
import { SHOPS, HOUSES } from './config/town';
import { LOCATIONS } from './config/locations';
import { TREE, STAGE, MAIN_FIRE, SMALL_FIRE, SPRING } from './config/landmarks';

/** forest: lets the benchmark page compare tree versions; the app always uses the default. */
/** labels: draw the floating place names (the tour overview, or when the visitor turns them on while walking). */
export function Town({ forest = <Forest />, labels = true }: { forest?: ReactNode; labels?: boolean }) {
  const shops = SHOPS;
  const houses = HOUSES;
  return (
    <>
      <Ground />
      <Entrance />
      {shops.map((s) => (
        <Shop key={s.name} position={s.p as [number, number, number]} rotation={s.r} name={s.name} awning={s.a} goods={s.g} />
      ))}
      {houses.map((h, i) => <House key={i} {...h} />)}
      <MountainTable />
      <InternationalCafe />
      <ChristmasTree position={[TREE.x, 0, TREE.z]} />
      <Stage position={[STAGE.x, 0, STAGE.z]} rotation={STAGE.rotation} />
      <StringLights from={[-5, 4.5, 16]} to={[5, 4.5, 16]} />
      <StringLights from={[-5, 4.5, 24]} to={[5, 4.5, 24]} />
      <StringLights from={[-5, 4.5, 32]} to={[5, 4.5, 32]} />
      <Bonfire position={[MAIN_FIRE.x, 0, MAIN_FIRE.z]} scale={MAIN_FIRE.scale} />
      <Spring position={[SPRING.x, 0, SPRING.z]} />
      <Bonfire position={[SMALL_FIRE.x, 0, SMALL_FIRE.z]} scale={SMALL_FIRE.scale} />
      {forest}
      <Mountains />
      <Falling count={3500} color="#ffffff" size={0.14} speed={1.3} area={[-70, 70, -90, 70]} />
      <Falling count={160} color="#fff6e6" size={0.32} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      <Falling count={40} color="#f28c28" size={0.3} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      {labels && LOCATIONS.map((l) => l.label && <Label key={l.id} position={l.label.position} text={l.label.text} soon={l.label.comingSoon} />)}
    </>
  );
}
