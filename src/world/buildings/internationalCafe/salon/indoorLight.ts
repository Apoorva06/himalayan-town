import * as THREE from 'three';
import type { Lamp } from '../../../config/cafeSalon';

/**
 * Lighting for the café's interior materials only (prototype, 4 Dec 2026). Three changes to three.js's standard shader:
 *
 * 1. **The sun stays outside.** The town has no shadows, so its low orange dusk sun used to light the interior straight
 *    through the walls, one of the causes of the red-brown room. Indoors, directional light is scaled by `sun` (0).
 * 2. **A neutral fill instead of the orange sky.** The town's sky light reaching inside stands for light bounced round the
 *    room. Indoors it keeps its brightness but takes the colour `fill` (warm white), at strength `fillStrength`.
 * 3. **Virtual lamps.** Each lamp in the room lights the surfaces near it per pixel (a soft inverse-square pool, the shade
 *    sending it mostly downwards), as diffuse light. These are not three.js lights: they cost nothing outside the café and
 *    leave the town's light count unchanged. The town's real lights (the fire and the chandelier) still give highlights.
 *
 * Contact shadows come from each surface's ambient-occlusion map (aoMap), which also darkens the lamp light.
 */
export const MAX_LAMPS = 16;

export interface IndoorUniforms {
  uSunIndoor: { value: number };
  uFill: { value: THREE.Color };
  uLampPos: { value: THREE.Vector3[] };
  uLampColor: { value: THREE.Color[] };
  uLampShape: { value: THREE.Vector3[] }; // radius, downwards share, range (0 = unlimited)
  uLampCount: { value: number };
}

export function createIndoorUniforms(lamps: Lamp[], toWorld: (u: number, v: number) => { x: number; z: number }, fill = '#e9dccb', fillStrength = 0.32, lampScale = 1, rangeScale = 1): IndoorUniforms {
  const pos: THREE.Vector3[] = [], color: THREE.Color[] = [], shape: THREE.Vector3[] = [];
  for (let i = 0; i < MAX_LAMPS; i++) {
    const l = lamps[i];
    if (!l) { pos.push(new THREE.Vector3()); color.push(new THREE.Color(0, 0, 0)); shape.push(new THREE.Vector3(1, 0, 0)); continue; }
    const w = toWorld(l.u, l.v);
    pos.push(new THREE.Vector3(w.x, l.y, w.z));
    color.push(new THREE.Color(l.color).multiplyScalar(l.power * lampScale));
    shape.push(new THREE.Vector3(l.radius, l.down, (l.range ?? 0) * rangeScale));
  }
  return {
    uSunIndoor: { value: 0 },
    uFill: { value: new THREE.Color(fill).multiplyScalar(fillStrength) },
    uLampPos: { value: pos }, uLampColor: { value: color }, uLampShape: { value: shape },
    uLampCount: { value: Math.min(lamps.length, MAX_LAMPS) },
  };
}

const HEADER = /* glsl */ `
uniform float uSunIndoor;
uniform vec3 uFill;
uniform vec3 uLampPos[ ${MAX_LAMPS} ];
uniform vec3 uLampColor[ ${MAX_LAMPS} ];
uniform vec3 uLampShape[ ${MAX_LAMPS} ];
uniform int uLampCount;
vec3 salonLamps( vec3 posView, vec3 nView ) {
  vec3 sum = vec3( 0.0 );
  for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) {
    if ( i >= uLampCount ) break;
    vec3 lp = ( viewMatrix * vec4( uLampPos[ i ], 1.0 ) ).xyz;
    vec3 d = lp - posView;
    float dist2 = dot( d, d );
    vec3 l = d * inversesqrt( max( dist2, 1e-4 ) );
    float r = uLampShape[ i ].x;
    // wrapped Lambert: a little light round the side, so curved upholstery does not go black at the edge
    float lambert = clamp( ( dot( nView, l ) + 0.25 ) / 1.25, 0.0, 1.0 );
    // the shade: light leaving downwards (lamp above the point) keeps full strength, upwards keeps (1 - down)
    vec3 upView = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
    // l points from the surface to the lamp, so it points up for a surface below the lamp
    float below = clamp( dot( l, upView ) * 2.0 + 0.5, 0.0, 1.0 );
    float shade = mix( 1.0, below, uLampShape[ i ].y );
    // the pool ends at the lamp's range (smoothly, as three.js does for its own lights), so lamps make pools, not an even wash
    float range = uLampShape[ i ].z;
    float edge = range > 0.0 ? pow( clamp( 1.0 - pow( dist2 / ( range * range ), 2.0 ), 0.0, 1.0 ), 2.0 ) : 1.0;
    sum += uLampColor[ i ] * lambert * shade * edge / ( dist2 + r * r );
  }
  return sum;
}
`;

/** Patches a material to use the indoor lighting (shares one program per material type: the cache key is constant). */
export function indoorMaterial<T extends THREE.Material>(m: T, u: IndoorUniforms): T {
  const prior = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prior?.call(m, shader, renderer);
    Object.assign(shader.uniforms, u);
    const begin = THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= uSunIndoor;',
    );
    shader.fragmentShader = HEADER + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', begin)
      .replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        #if defined( RE_IndirectDiffuse )
          // all even light (the town's sky light and the environment map's diffuse part) becomes one neutral fill
          irradiance = dot( irradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * uFill * 3.0;
          irradiance += salonLamps( geometryPosition, geometryNormal );
        #endif
      `);
  };
  m.customProgramCacheKey = () => 'cafe-salon-indoor';
  m.needsUpdate = true;
  return m;
}
