import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { frameTarget } from './loading/compileForFrame';

/**
 * Anti-aliasing after the frame is drawn (stabilisation, 7 Dec 2026; the user: "fix all the whole town flickering").
 * Multisampling (4x) smooths geometry edges but not the shimmer of fine patterns moving across pixels (lattice windows,
 * tapestries, rugs, sign lettering and borders, canopy scallops, lace). A post pass catches what multisampling leaves.
 *
 * The scene is drawn into a multisampled target (so multisampling and alpha-to-coverage still work), then `mode` runs:
 * 'smaa' (edge-aware, keeps texture detail) or 'fxaa' (softer, catches more). OutputPass applies the same tone mapping,
 * exposure and colour space the canvas used, so the look is unchanged apart from the smoothing. 'off' = render as before.
 * Taking over the render: this component's frame callback has priority 1, so R3F's own render is skipped.
 */
export type AAMode = 'off' | 'smaa' | 'fxaa';

export function AntiAlias({ mode }: { mode: AAMode }) {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    if (mode === 'off') return null;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: gl.capabilities.isWebGL2 ? 4 : 0 });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    if (mode === 'smaa') c.addPass(new SMAAPass());
    c.addPass(new OutputPass());
    if (mode === 'fxaa') c.addPass(new ShaderPass(FXAAShader)); // FXAA on the final (tone-mapped, sRGB) image
    return c;
  }, [mode, gl, scene, camera]);
  useEffect(() => {
    if (!composer) return;
    const dpr = gl.getPixelRatio();
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
    for (const p of composer.passes) {
      const u = (p as ShaderPass).material?.uniforms?.resolution;
      if (u) u.value.set(1 / (size.width * dpr), 1 / (size.height * dpr));
    }
  }, [composer, gl, size]);
  useEffect(() => {
    // count the whole frame (scene pass and post passes) in renderer.info, not only the last pass
    if (!composer) return;
    gl.info.autoReset = false;
    frameTarget.current = composer.readBuffer; // warm-up compiles build the off-screen programs the frame draws with
    return () => { gl.info.autoReset = true; if (frameTarget.current === composer.readBuffer) frameTarget.current = null; composer.dispose(); };
  }, [composer, gl]);
  useFrame((_, dt) => { if (composer) { gl.info.reset(); composer.render(dt); } }, composer ? 1 : 0);
  return null;
}
