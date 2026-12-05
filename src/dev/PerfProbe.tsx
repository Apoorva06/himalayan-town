import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Test-only performance probe (?test=1&perf=1): records frame times and what each frame draws, for scripts/measure-cafe-perf.mjs.
 * window.__perf() returns the samples so far: frame times in ms, draw calls, triangles, live textures, geometries, shader
 * programs, and the GPU the browser reports (so a software renderer is never mistaken for the real laptop GPU).
 */
export function PerfProbe() {
  const { gl } = useThree();
  const last = useRef(0);
  const data = useRef({ frameMs: [] as number[], calls: [] as number[], triangles: [] as number[] });

  useEffect(() => {
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    (window as unknown as { __perf?: () => object; __perfReset?: () => void }).__perf = () => ({
      gpu,
      ...data.current,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
      programs: gl.info.programs?.length ?? 0,
      pixelRatio: gl.getPixelRatio(),
      size: [gl.domElement.width, gl.domElement.height],
    });
    (window as unknown as { __perfReset?: () => void }).__perfReset = () => { data.current = { frameMs: [], calls: [], triangles: [] }; };
  }, [gl]);

  useFrame(() => {
    const now = performance.now();
    if (last.current) {
      const d = data.current;
      d.frameMs.push(now - last.current);
      // gl.info is reset at the start of each render, so here it still holds the previous frame's totals
      d.calls.push(gl.info.render.calls);
      d.triangles.push(gl.info.render.triangles);
      if (d.frameMs.length > 2000) { d.frameMs.shift(); d.calls.shift(); d.triangles.shift(); }
    }
    last.current = now;
  });
  return null;
}
