import { Ground } from './terrain/Ground';
import { Mountains } from './terrain/Mountains';
import { Entrance } from './landmarks/Entrance';
import { Shop } from './buildings/Shop';
import { House } from './buildings/House';
import { ChristmasTree } from './landmarks/ChristmasTree';
import { Stage } from './landmarks/Stage';
import { StringLights } from './landmarks/StringLights';
import { Bonfire } from './landmarks/Bonfire';
import { Spring } from './landmarks/Spring';
import { Forest } from './vegetation/Forest';
import { Falling } from './weather/Falling';
import { Label } from './Label';
import { SHOPS, HOUSES } from './config/town';

export function Town() {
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
      <ChristmasTree position={[-5, 0, -5]} />
      <Stage position={[13, 0, -3]} rotation={-Math.PI / 2} />
      <StringLights from={[-5, 4.5, 16]} to={[5, 4.5, 16]} />
      <StringLights from={[-5, 4.5, 24]} to={[5, 4.5, 24]} />
      <StringLights from={[-5, 4.5, 32]} to={[5, 4.5, 32]} />
      <Bonfire position={[-22, 0, -53]} />
      <Spring position={[31, 0, -38]} />
      <Bonfire position={[37, 0, -42]} scale={0.6} />
      <Forest />
      <Mountains />
      <Falling count={3500} color="#ffffff" size={0.14} speed={1.3} area={[-70, 70, -90, 70]} />
      <Falling count={160} color="#fff6e6" size={0.32} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      <Falling count={40} color="#f28c28" size={0.3} speed={0.5} area={[-6, 6, -29, -17]} height={8} />
      <Label position={[-5, 14, -5]} text="Central square" />
      <Label position={[0, 8, 28]} text="Artisan lane" />
      <Label position={[25, 11, -22]} text="International café" />
      <Label position={[-22, 7, -53]} text="Main forest bonfire" />
      <Label position={[31, 6, -38]} text="Hidden spring" />
      <Label position={[0, 7, -23]} text="Harsingar courtyard" soon />
      <Label position={[-33, 8, -36]} text="Community courtyard" soon />
      <Label position={[29, 8, -56]} text="Stargazing terrace" soon />
      <Label position={[2, 6, -62]} text="Forest trail" soon />
    </>
  );
}
