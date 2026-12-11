import type * as THREE from 'three';

/**
 * Compile shaders for the render state the frame actually uses (shader-dedup pass, 11 Dec 2026).
 *
 * three.js builds a different shader program for a material depending on where it is drawn: straight to the screen
 * (tone mapping + sRGB output baked into the shader) or into an off-screen render target (no tone mapping, linear output).
 * With anti-aliasing on, the town is drawn into the AntiAlias composer's render target and OutputPass applies tone mapping
 * once at the end. Every warm-up compile ran with no render target bound, so it built the "to the screen" version of
 * every material, which the real frame never uses: the real frame then compiled each material a second time (measured:
 * 428 of 647 programs were never-drawn screen versions). Binding the frame's target while compileAsync gathers its
 * programs (synchronously, at the call) makes the warm-up build exactly the programs the frame draws with. Nothing drawn
 * changes: only which programs get prepared ahead.
 */
export const frameTarget: { current: THREE.WebGLRenderTarget | null } = { current: null };

/**
 * Reasons the background warm-up (ShaderWarmup) must wait. The town adds one while it loads hidden: its pool of point
 * lights sits inside the hidden town group, so a compile then sees no point lights and builds a "0 lights" program for
 * every material, never drawn once the town (and its 5 pool lights) shows (measured: about half the programs left after
 * the render-target fix). The town's own reveal compiles everything under the final lights instead.
 */
export const warmupHold = new Set<string>();

export function compileForFrame(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, targetScene?: THREE.Scene): Promise<THREE.Object3D> {
  const prev = gl.getRenderTarget();
  gl.setRenderTarget(frameTarget.current);
  try {
    return gl.compileAsync(scene, camera, targetScene);
  } finally {
    gl.setRenderTarget(prev);
  }
}
