/**
 * The town's entry point for the Whispering Garden (src/world/town/slots.tsx finds this file with import.meta.glob and
 * mounts it in place of the markers). `slots` are the layout's slots in town metres; the garden stands at the layout's
 * centre (found from the storyteller's chair slot), on the town's ground height, with the town's picture quality.
 * The ground is the terrain's (natural snow and footpath material); the garden adds its own trees, props and details.
 */
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettings } from '../../../app/settings/store';
import { groundHeight } from '../../../physics/ground';
import { GARDEN } from '../../config/whisperingGarden';
import { WhisperingGarden as Garden } from '../../places/whisperingGarden/WhisperingGarden';

interface Slot { kind: string; x: number; z: number; rot?: number }

export function WhisperingGarden({ slots }: { slots: Slot[] }) {
  const quality = useSettings((s) => s.quality);
  const { scene, gl, camera } = useThree();
  if (import.meta.env.DEV) Object.assign(window, { __gardenScene: scene, __gardenGL: gl, __gardenCamera: camera, __gardenTHREE: THREE });
  const chair = slots.find((s) => s.kind === 'storyteller_chair');
  const cx = chair ? chair.x - GARDEN.storyteller.x : GARDEN.layoutCentre[0], cz = chair ? chair.z - GARDEN.storyteller.z : GARDEN.layoutCentre[1];
  return <Garden position={[cx, groundHeight(cx, cz), cz]} rotationY={0} quality={quality} ground="none" mist={0.8} snowfall={false} />;
}
