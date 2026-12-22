import * as THREE from 'three';

/**
 * One physically based material for every building in the city.
 *
 * Buildings are instanced unit boxes (base at y=0). The shader recovers each instance's real size
 * from its matrix and draws the facade procedurally in metres-on-the-board: floors, window bays,
 * glazing with sky reflection, slab bands, stilt parking, AC units, shopfronts, curtain walls and
 * roofs. No textures, so the whole city costs one draw call per building kind and zero downloads.
 *
 * Per-instance data: instanceColor = wall colour, aStyle = (style, floorHeight, bayWidth, seed).
 */

export const FACADE_STYLE = {
  residential: 0,
  glass: 1,
  mall: 2,
  bungalow: 3,
  shop: 4,
  shed: 5,
} as const;

export type FacadeStyle = keyof typeof FACADE_STYLE;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aStyle;
varying vec3 vFacadeLocal;
varying vec3 vFacadeNormal;
varying vec3 vFacadeSize;
varying vec4 vFacadeStyle;
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 facadeScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vec3 facadeScale = vec3(1.0);
#endif
vFacadeLocal = position * facadeScale;
vFacadeNormal = normal;
vFacadeSize = facadeScale;
vFacadeStyle = aStyle;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uNight;
varying vec3 vFacadeLocal;
varying vec3 vFacadeNormal;
varying vec3 vFacadeSize;
varying vec4 vFacadeStyle;

float facadeHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float box2(vec2 p, vec2 a, vec2 b) {
  vec2 s = step(a, p) * step(p, b);
  return s.x * s.y;
}
`;

const FRAGMENT_BODY = /* glsl */ `
#include <color_fragment>
float fGlass = 0.0;
float fMetal = 0.0;
float fLit = 0.0;
{
  vec3 n = normalize(vFacadeNormal);
  vec3 wall = diffuseColor.rgb;
  float h = vFacadeLocal.y;
  float style = vFacadeStyle.x;
  float fh = vFacadeStyle.y;
  float bw = vFacadeStyle.z;
  float seed = vFacadeStyle.w;

  if (n.y > 0.5) {
    // Roof terrace: light concrete with a faint waterproofing grid and a parapet edge.
    vec2 r = vFacadeLocal.xz;
    float grid = step(0.94, fract(r.x * 40.0)) + step(0.94, fract(r.y * 40.0));
    vec3 roof = mix(vec3(0.70, 0.69, 0.66), vec3(0.62, 0.61, 0.58), clamp(grid, 0.0, 1.0) * 0.5);
    float edge = min(0.5 * vFacadeSize.x - abs(r.x), 0.5 * vFacadeSize.z - abs(r.y));
    roof = mix(wall * 0.96, roof, step(0.008, edge));
    if (style > 0.5 && style < 1.5) roof = vec3(0.55, 0.57, 0.58);
    diffuseColor.rgb = roof;
  } else if (n.y < -0.5) {
    diffuseColor.rgb = wall * 0.5;
  } else {
    float u = abs(n.x) > 0.5 ? vFacadeLocal.z : vFacadeLocal.x;
    u += 10.0;
    float fl = floor(h / fh);
    float fy = fract(h / fh);
    float bay = floor(u / bw);
    float fx = fract(u / bw);
    float rnd = facadeHash(vec2(bay, fl) + seed * 17.0);
    float topBand = step(vFacadeSize.y - 0.012, h);
    fLit = step(0.42, facadeHash(vec2(bay * 1.7, fl * 3.1) + seed));
    vec3 glassDark = vec3(0.10, 0.16, 0.21);
    vec3 glassSky = vec3(0.46, 0.60, 0.72);
    vec3 glass = mix(glassDark, glassSky, 0.25 + 0.45 * fy + 0.2 * rnd);
    vec3 col = wall;

    if (style < 0.5) {
      // Residential apartments: stilt parking, slab bands, punched windows, AC units.
      if (fl < 0.5) {
        float pillar = step(fx, 0.14);
        col = mix(vec3(0.20, 0.21, 0.22), wall * 0.92, pillar);
      } else {
        float win = box2(vec2(fx, fy), vec2(0.2, 0.3), vec2(0.8, 0.84));
        float frame = box2(vec2(fx, fy), vec2(0.17, 0.27), vec2(0.83, 0.87)) - win;
        float curtain = step(0.62, rnd) * step(fy, 0.84) * step(0.3, fy);
        vec3 pane = mix(glass, vec3(0.86, 0.80, 0.68), curtain * 0.55);
        col = mix(col, vec3(0.93, 0.93, 0.92), frame);
        col = mix(col, pane, win);
        fGlass = win * (1.0 - curtain * 0.6);
        float slab = step(fy, 0.07);
        col = mix(col, wall * 1.08 + 0.04, slab);
        float ac = step(0.8, rnd) * box2(vec2(fx, fy), vec2(0.84, 0.3), vec2(0.97, 0.48));
        col = mix(col, vec3(0.80, 0.80, 0.78), ac);
      }
    } else if (style < 1.5) {
      // Glass office: curtain wall with mullions and floor spandrels.
      float mull = step(fx, 0.06) + step(0.94, fx);
      float spandrel = step(fy, 0.16);
      col = glass * (0.85 + 0.3 * rnd);
      fGlass = 1.0;
      col = mix(col, vec3(0.28, 0.30, 0.32), clamp(mull + spandrel, 0.0, 1.0));
      fGlass *= 1.0 - clamp(mull + spandrel, 0.0, 1.0);
      fMetal = clamp(mull + spandrel, 0.0, 1.0) * 0.6;
      if (fl < 0.5) { col = mix(glassSky, vec3(0.9), 0.3); fGlass = 0.8; }
    } else if (style < 2.5) {
      // Shopping complex: glazed ground floor, signage band, ribbon windows.
      if (fl < 0.5) {
        col = mix(glass * 1.2, vec3(0.25), step(fx, 0.05));
        fGlass = 1.0 - step(fx, 0.05);
      } else {
        float ribbon = box2(vec2(fx, fy), vec2(0.0, 0.42), vec2(1.0, 0.7));
        col = mix(wall, glass, ribbon);
        fGlass = ribbon;
        float sign = step(1.5, fl) * step(fl, 1.5) * box2(vec2(fx, fy), vec2(0.1, 0.1), vec2(0.9, 0.35)) * step(0.5, rnd);
        col = mix(col, vec3(0.03, 0.30, 0.21), sign);
      }
    } else if (style < 3.5) {
      // Bungalow: wide windows with frames, a door on the ground floor.
      float win = box2(vec2(fx, fy), vec2(0.22, 0.34), vec2(0.78, 0.78));
      float frame = box2(vec2(fx, fy), vec2(0.18, 0.3), vec2(0.82, 0.82)) - win;
      col = mix(col, vec3(0.36, 0.24, 0.16), frame);
      col = mix(col, glass, win);
      fGlass = win;
      float door = step(fl, 0.5) * step(rnd, 0.3) * box2(vec2(fx, fy), vec2(0.35, 0.0), vec2(0.65, 0.8));
      col = mix(col, vec3(0.32, 0.20, 0.12), door);
      fGlass *= 1.0 - door;
      col = mix(col, wall * 0.75, step(fy, 0.05));
    } else if (style < 4.5) {
      // Street shops: rolling shutters or glass, coloured awnings, flat above.
      if (fl < 0.5) {
        float open = step(0.35, rnd);
        vec3 shutter = vec3(0.55, 0.56, 0.56) * (0.9 + 0.1 * step(0.5, fract(fy * 18.0)));
        vec3 front = mix(shutter, mix(vec3(0.95, 0.88, 0.70), glass, 0.4), open);
        float opening = box2(vec2(fx, fy), vec2(0.06, 0.0), vec2(0.94, 0.78));
        col = mix(wall, front, opening);
        fGlass = opening * open * 0.6;
        vec3 awning = mix(vec3(0.75, 0.22, 0.16), vec3(0.05, 0.36, 0.25), step(0.5, facadeHash(vec2(bay, seed))));
        awning = mix(awning, vec3(0.85, 0.65, 0.2), step(0.8, facadeHash(vec2(seed, bay))));
        col = mix(col, awning, box2(vec2(fx, fy), vec2(0.0, 0.8), vec2(1.0, 0.95)));
      } else {
        float win = box2(vec2(fx, fy), vec2(0.25, 0.3), vec2(0.75, 0.8));
        col = mix(col, glass, win);
        fGlass = win;
      }
    } else {
      // Industrial shed: corrugated metal cladding, high strip windows.
      float rib = 0.5 + 0.5 * sin(u * 900.0);
      col = mix(wall * 0.88, wall * 1.05, rib);
      fMetal = 0.5;
      float strip = step(vFacadeSize.y - fh * 0.35, h) * step(h, vFacadeSize.y - fh * 0.1);
      col = mix(col, glass, strip);
      fGlass = strip;
    }

    // Parapet cap and a soft contact shadow at the base.
    col = mix(col, wall * 1.1 + 0.03, topBand);
    col *= mix(0.72, 1.0, smoothstep(0.0, 0.05, h));
    diffuseColor.rgb = col;
  }
}
`;

/** Shared uniform: 0 by day, 1 at night (lit windows). */
export type FacadeMaterial = THREE.MeshStandardMaterial & { userData: { night: { value: number } } };

export function createFacadeMaterial(): FacadeMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0 }) as FacadeMaterial;
  const night = { value: 0 };
  material.userData.night = night;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', FRAGMENT_BODY)
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, fGlass);\nroughnessFactor = mix(roughnessFactor, 0.4, fMetal);'
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, max(fMetal, fGlass * 0.35));'
      );
  };
  material.customProgramCacheKey = () => 'aapnu-facade-v2';
  return material;
}

/** Adds the per-instance style attribute to a geometry that will be instanced `count` times. */
export function withStyleAttribute(geometry: THREE.BufferGeometry, styles: Float32Array): THREE.BufferGeometry {
  geometry.setAttribute('aStyle', new THREE.InstancedBufferAttribute(styles, 4));
  return geometry;
}
