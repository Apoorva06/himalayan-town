/**
 * The International café in the Material Playground. It is the same component the town uses; this wrapper feeds it the
 * playground's live values: the house material slots (timber, carved wood, stone, slate), the snow setting and the café finishes
 * (glass, lamps, interior, water). The café is moved so its centre sits at the origin, where the playground camera looks.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { InternationalCafe, type CafeHandles } from '../world/buildings/internationalCafe/InternationalCafe';
import { applyCafeExtras, applyCafeLook, applyWaterExtras } from '../world/buildings/internationalCafe/materials';
import { icView } from '../world/buildings/internationalCafe/view';
import { applySnow, type SnowUniforms } from './materials/builders';
import { IC } from '../world/config/internationalCafe';
import { Ground } from '../world/terrain/Ground';
import { usePlayground } from './store';

export function CafeSubject() {
  const handles = useRef<CafeHandles | null>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback((h: CafeHandles) => { handles.current = h; setReady(true); }, []);

  useEffect(() => {
    if (!ready) return;
    const apply = () => {
      const h = handles.current;
      if (!h) return;
      const s = usePlayground.getState();
      applyCafeLook(h.materials, s.sets[s.view === 'B' ? 'B' : 'A'], s.cafeExtras);
      applyCafeExtras(h.materials, s.cafeExtras);
      applyWaterExtras(h.water, s.cafeExtras);
      h.spill.opacity = s.cafeExtras.lightSpill;
      // the four surface materials share one snow uniform object
      applySnow((h.materials.stone.userData.pgUniforms as unknown) as SnowUniforms, s.snowTown);
      icView.hideRoof = s.cafeHideRoof;
    };
    apply();
    const unsubscribe = usePlayground.subscribe(apply);
    return () => { unsubscribe(); icView.hideRoof = false; };
  }, [ready]);

  return (
    <group position={[-IC.centre.x, 0, -IC.centre.z]}>
      <Ground />
      <InternationalCafe onReady={onReady} />
    </group>
  );
}
