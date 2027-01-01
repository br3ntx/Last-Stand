// What things are made of. Every part of a model gets a surface (suit fabric, mushroom skin, metal...),
// and one shared material draws them all, so a crowd still only costs one draw call.
import * as THREE from 'three';

const GRAIN = 0;
const FIBRE = 1;
const WEAVE = 2;
const PORES = 3;

interface Surface {
  /** 0 is a mirror, 1 is chalk. */
  rough: number;
  metal: number;
  /** Which pattern of the detail texture to use, and how strongly (0 to 0.99). */
  pattern: number;
  amount: number;
  /** How many times the pattern repeats per unit. */
  scale: number;
}
const make = (rough: number, metal: number, pattern: number, amount: number, scale = 0.6): Surface => ({ rough, metal, pattern, amount, scale });

export const SURFACES = {
  skin: make(0.72, 0, FIBRE, 0.5, 0.55),
  cap: make(0.36, 0, PORES, 0.5, 0.6),
  spot: make(0.8, 0, GRAIN, 0.45, 0.9),
  gill: make(0.85, 0, FIBRE, 0.8, 0.9),
  cloth: make(0.8, 0, WEAVE, 0.5, 1.15),
  rubber: make(0.55, 0, GRAIN, 0.3, 0.8),
  paint: make(0.25, 0.05, GRAIN, 0.3, 0.4),
  metal: make(0.3, 0.85, FIBRE, 0.35, 0.8),
  /** Painted steel: shiny, but keeps its own color. */
  steel: make(0.38, 0.4, GRAIN, 0.4, 0.5),
  glass: make(0.05, 0.35, GRAIN, 0, 0.5),
  wet: make(0.12, 0, GRAIN, 0.05, 0.5),
  bone: make(0.38, 0, FIBRE, 0.35, 0.9),
  fur: make(0.95, 0, FIBRE, 0.95, 0.7),
  ice: make(0.08, 0.1, PORES, 0.35, 0.35),
  plant: make(0.6, 0, FIBRE, 0.7, 0.7),
  wood: make(0.85, 0, FIBRE, 0.85, 0.8),
  stone: make(0.92, 0, GRAIN, 0.55, 0.45),
  asphalt: make(0.95, 0, GRAIN, 0.6, 0.55),
  sand: make(0.95, 0, GRAIN, 0.5, 0.16),
  snow: make(0.8, 0, GRAIN, 0.3, 0.14),
  sea: make(0.18, 0, PORES, 0.55, 0.07),
  matte: make(0.95, 0, GRAIN, 0, 0.5),
  /** Shines by itself and ignores light. */
  glow: make(1, 0, GRAIN, 0, 0.5),
};
export type SurfaceName = keyof typeof SURFACES;

/** Seamless patterns, drawn once at start-up: grain, fibres, weave and pores in the four color channels. */
function detailTexture(): THREE.DataTexture {
  const size = 256;
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const noise = (across: number, down: number) => {
    const grid = Float32Array.from({ length: across * down }, random);
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => {
      const fx = (x / size) * across;
      const fy = (y / size) * down;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const u = ease(fx - x0);
      const v = ease(fy - y0);
      const at = (i: number, j: number) => grid[(j % down) * across + (i % across)];
      return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
    };
  };
  const grain = [noise(7, 7), noise(17, 17), noise(41, 41), noise(97, 97)];
  const fibre = [noise(14, 3), noise(37, 5), noise(83, 9)];
  const dots = Array.from({ length: 46 }, () => [random() * size, random() * size, 9 + random() * 15]);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const g = grain[0](x, y) * 0.34 + grain[1](x, y) * 0.3 + grain[2](x, y) * 0.2 + grain[3](x, y) * 0.16;
      data[i] = clamp((g - 0.5) * 1.7 + 0.5);
      const f = fibre[0](x, y) * 0.35 + fibre[1](x, y) * 0.4 + fibre[2](x, y) * 0.25;
      data[i + 1] = clamp((f - 0.5) * 1.8 + 0.5);
      // Threads going over and under each other.
      const over = (Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0;
      const ridge = Math.sin((((over ? x : y) % 16) / 16) * Math.PI);
      const bend = Math.sin((((over ? y : x) % 16) / 16) * Math.PI);
      data[i + 2] = clamp(0.12 + ridge * 0.5 + bend * 0.24 + (g - 0.5) * 0.4);
      let pore = 0;
      for (const [dx, dy, r] of dots) {
        const ax = Math.abs(x - dx);
        const ay = Math.abs(y - dy);
        const d = Math.hypot(Math.min(ax, size - ax), Math.min(ay, size - ay)) / r;
        if (d < 1) pore = Math.max(pore, (1 - d * d) ** 2);
      }
      data[i + 3] = clamp(0.3 + pore * 0.55 + (g - 0.5) * 0.5);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const shared = { uDetail: { value: null as THREE.Texture | null }, uRim: { value: new THREE.Color('#bfe8ff') }, uGround: { value: new THREE.Color('#2fa9ee') }, uSky: { value: 0.32 } };
const all = new Set<THREE.MeshStandardMaterial>();
let simple = false;

/** The colors that reach things from the sky and from the ground. */
export function setSky(rim: string, ground: string, strength: number): void {
  shared.uRim.value.set(rim);
  shared.uGround.value.set(ground);
  shared.uSky.value = strength;
}

export const isSimple = (): boolean => simple;

/** Turns the fine patterns off, for devices that cannot keep up. */
export function simplify(): void {
  if (simple) return;
  simple = true;
  for (const m of all) {
    m.defines = { ...m.defines, SIMPLE: '' };
    m.needsUpdate = true;
  }
}

/**
 * `crowd` adds walking legs, cap colors and hit flashes for the instanced characters.
 * `scenery` has no real reflections and leaves out the light around edges, which would turn a long road hazy.
 * `far` skips the bumps and reflections, for things that are too small on the screen to show them.
 */
export function surfaceMaterial({ crowd = false, scenery = false, far = false } = {}): THREE.MeshStandardMaterial {
  shared.uDetail.value ??= detailTexture();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  if (far) material.defines = { ...material.defines, FAR: '' };
  if (simple) material.defines = { ...material.defines, SIMPLE: '' };
  material.customProgramCacheKey = () => `surface-${crowd}-${scenery}-${far}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    const swap = (source: string, pairs: [string, string][]) =>
      pairs.reduce((code, [chunk, extra]) => code.replace(`#include <${chunk}>`, `#include <${chunk}>\n${extra}`), source);
    shader.vertexShader = swap(shader.vertexShader, [
      [
        'common',
        `attribute vec4 aPart; // leg, cap color, crease shading, glow
        attribute vec4 aSurf; // roughness, metalness, pattern + amount, scale
        varying vec3 vSpot;
        varying vec3 vFace;
        varying vec4 vSurf;
        varying vec2 vShade;
        ${crowd ? 'attribute vec3 iLook; attribute vec3 iCap;' : ''}`,
      ],
      [
        'color_vertex',
        `vSurf = aSurf;
        vShade = aPart.zw;
        vSpot = position;
        vFace = normal;
        ${crowd ? 'vColor.rgb = mix(vColor.rgb, iCap, aPart.y); vColor.rgb = mix(vColor.rgb, vec3(1.5), iLook.z);' : ''}`,
      ],
      ['begin_vertex', crowd ? 'transformed.z += aPart.x * sin(iLook.x) * iLook.y * max(0.0, 0.85 - position.y);' : ''],
    ]);
    shader.fragmentShader = swap(shader.fragmentShader, [
      [
        'common',
        `uniform sampler2D uDetail;
        uniform vec3 uRim;
        uniform vec3 uGround;
        uniform float uSky;
        varying vec3 vSpot;
        varying vec3 vFace;
        varying vec4 vSurf;
        varying vec2 vShade;`,
      ],
      [
        'color_fragment',
        `float detail = 0.5;
        vec2 bump = vec2(0.0);
        float amount = fract(vSurf.z + 0.001);
        #ifndef SIMPLE
        {
          // The pattern is projected straight onto the side that faces us most, so no model needs
          // texture coordinates. Near an edge it fades into the pattern of the next side.
          vec3 facing = abs(normalize(vFace));
          vec3 p = vSpot * vSurf.w;
          vec3 px = dFdx(p);
          vec3 py = dFdy(p);
          bool isX = facing.x > facing.y && facing.x > facing.z;
          bool isY = !isX && facing.y > facing.z;
          vec2 uv = isX ? p.zy : isY ? p.xz : p.xy;
          vec2 ux = isX ? px.zy : isY ? px.xz : px.xy;
          vec2 uy = isX ? py.zy : isY ? py.xz : py.xy;
          float pattern = floor(vSurf.z + 0.001);
          vec4 pick = vec4(pattern < 0.5, abs(pattern - 1.0) < 0.5, abs(pattern - 2.0) < 0.5, pattern > 2.5);
          float here = dot(textureGrad(uDetail, uv, ux, uy), pick);
          float most = max(facing.x, max(facing.y, facing.z));
          float middle = facing.x + facing.y + facing.z - most - min(facing.x, min(facing.y, facing.z));
          float edge = smoothstep(0.0, 0.3, most - middle);
          detail = here;
          #ifndef FAR
          if (edge < 1.0) {
            bool nextX = !isX && (isY ? facing.x > facing.z : facing.x > facing.y);
            bool nextY = !isY && !nextX && (isX ? facing.y > facing.z : true);
            vec2 nv = nextX ? p.zy : nextY ? p.xz : p.xy;
            vec2 nx = nextX ? px.zy : nextY ? px.xz : px.xy;
            vec2 ny = nextX ? py.zy : nextY ? py.xz : py.xy;
            detail = mix(dot(textureGrad(uDetail, nv, nx, ny), pick), here, 0.5 + 0.5 * edge);
          }
          // How much the pattern rises toward the next pixel. That becomes small bumps in the light.
          bump = vec2(dot(textureGrad(uDetail, uv + ux, ux, uy), pick), dot(textureGrad(uDetail, uv + uy, ux, uy), pick)) - here;
          bump *= amount * edge;
          #endif
          #ifdef FAR
          float patches = 0.5;
          #else
          float patches = texture2D(uDetail, p.xy * 0.31 + p.z * 0.23).r;
          #endif
          diffuseColor.rgb *= 1.0 + (detail - 0.5) * amount * 0.95 + (patches - 0.5) * amount * 0.5;
        }
        #endif
        diffuseColor.rgb *= mix(vec3(0.62, 0.56, 0.78) * vShade.x, vec3(1.0), vShade.x);`,
      ],
      ['roughnessmap_fragment', 'roughnessFactor = clamp(vSurf.x + (0.5 - detail) * amount * 0.5, 0.04, 1.0);'],
      ['metalnessmap_fragment', 'metalnessFactor = vSurf.y;'],
      [
        'normal_fragment_maps',
        `#if !defined(SIMPLE) && !defined(FAR)
        {
          // Turns the pattern into small bumps that catch the light.
          vec3 sx = dFdx(vViewPosition);
          vec3 sy = dFdy(vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 slope = sign(det) * 0.085 * (bump.x * r1 + bump.y * r2);
          normal = normalize(abs(det) * normal + slope);
        }
        #endif`,
      ],
      [
        'emissivemap_fragment',
        `float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        ${scenery ? '' : 'totalEmissiveRadiance += uRim * edge * 0.16 * vShade.x * (1.0 - vSurf.x * 0.5);'}`,
      ],
    ]);
    if (far || scenery) {
      // Real reflections are only worth their cost up close. This is the average color of the sky instead.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        `vec3 around = mix(uGround, uRim, inverseTransformDirection(normal, viewMatrix).y * 0.5 + 0.5) * uSky;
        irradiance += around * PI;
        radiance += around;`,
      );
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight = mix(outgoingLight, vColor.rgb * 1.12 + emissive, vShade.y);
      #include <opaque_fragment>`,
    );
  };
  all.add(material);
  material.addEventListener('dispose', () => all.delete(material));
  return material;
}

/**
 * Works out which points sit in a crease or under something, so they can be darker.
 * The model is filled into a grid of little cells, and each point looks around for filled ones.
 */
export function creaseShading(geometry: THREE.BufferGeometry): Float32Array {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const count = position.count;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const span = max.clone().sub(min);
  const cell = Math.max(span.x, span.y, span.z) / 44;
  const nx = Math.ceil(span.x / cell) + 1;
  const ny = Math.ceil(span.y / cell) + 1;
  const nz = Math.ceil(span.z / cell) + 1;
  const filled = new Uint8Array(nx * ny * nz);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const index = geometry.index;
  const corners = index ? index.count : count;
  const point = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(position, index ? index.getX(i) : i);
  for (let i = 0; i < corners; i += 3) {
    point(a, i);
    point(b, i + 1).sub(a);
    point(c, i + 2).sub(a);
    const steps = Math.min(40, Math.ceil(Math.max(b.length(), c.length()) / (cell * 0.7)) + 1);
    for (let u = 0; u <= steps; u++) {
      for (let v = 0; v <= steps - u; v++) {
        const x = Math.floor((a.x + (b.x * u + c.x * v) / steps - min.x) / cell);
        const y = Math.floor((a.y + (b.y * u + c.y * v) / steps - min.y) / cell);
        const z = Math.floor((a.z + (b.z * u + c.z * v) / steps - min.z) / cell);
        filled[(z * ny + y) * nx + x] = 1;
      }
    }
  }
  const looks = Array.from({ length: 22 }, (_, i) => {
    const y = 1 - ((i + 0.5) / 22) * 2;
    const r = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r);
  });
  const shade = new Float32Array(count);
  const n = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    a.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    a.addScaledVector(n, cell * 1.8);
    let blocked = 0;
    let total = 0;
    for (const look of looks) {
      const facing = look.dot(n);
      if (facing < 0.15) continue;
      total += facing;
      for (let step = 1; step <= 7; step++) {
        q.copy(a).addScaledVector(look, cell * 1.25 * step);
        const x = Math.floor((q.x - min.x) / cell);
        const y = Math.floor((q.y - min.y) / cell);
        const z = Math.floor((q.z - min.z) / cell);
        const ground = q.y < min.y;
        if (!ground && (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz)) continue;
        if (ground || filled[(z * ny + y) * nx + x]) {
          blocked += facing * (1 - step / 9) * (ground ? 0.6 : 1);
          break;
        }
      }
    }
    shade[i] = Math.max(0.22, 1 - (blocked / total) * 1.15);
  }
  return shade;
}

/** A small sky for shiny things to reflect. */
export function reflections(gl: THREE.WebGLRenderer, sky: string, ground: string, sun: string): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = new THREE.SphereGeometry(10, 24, 16);
  const top = new THREE.Color(sky).lerp(new THREE.Color('#ffffff'), 0.25);
  const low = new THREE.Color(ground);
  const colors = new Float32Array(dome.attributes.position.count * 3);
  const mixed = new THREE.Color();
  for (let i = 0; i < dome.attributes.position.count; i++) {
    const t = THREE.MathUtils.smoothstep(dome.attributes.position.getY(i) / 10, -0.25, 0.35);
    mixed.copy(low).lerp(top, t).toArray(colors, i * 3);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const light = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(sun).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  light(-5, 7, 3, 4, 4, 9);
  light(6, 4, 5, 2, 5, 3);
  const generator = new THREE.PMREMGenerator(gl);
  const texture = generator.fromScene(scene, 0.03).texture;
  generator.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return texture;
}
