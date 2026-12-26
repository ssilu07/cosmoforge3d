// ============================================================================
// CosmoForge Web: Realistic Space Materials
// Sun-aware shaders for planets, atmospheres, rings, stars, black holes & sky
// ============================================================================

import * as THREE from 'three';

/** World-space direction from a body towards its light source. */
export type SunUniform = { value: THREE.Vector3 };

const OUTPUT_CHUNKS = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/** Impact heat of one body, shared between its data and its surface shader. */
export interface HeatUniforms {
  /** 0 (cold) to 1 (fully molten) */
  uHeat: { value: number };
  /** Direction of the impact point, fixed to the turning surface */
  uImpactDir: { value: THREE.Vector3 };
  /** 1 for rock, which cracks into glowing seams; 0 for gas, which glows smoothly */
  uCrust: { value: number };
}

export function createHeatUniforms(isRocky: boolean): HeatUniforms {
  return {
    uHeat: { value: 0 },
    uImpactDir: { value: new THREE.Vector3(1, 0, 0) },
    uCrust: { value: isRocky ? 1 : 0 },
  };
}

/** Heat at a point on the surface: strongest at the impact, reaching everywhere when `uHeat` is high. */
const HEAT_LEVEL_CHUNK = /* glsl */ `
  uniform float uHeat;
  uniform vec3 uImpactDir;
  varying vec3 vSurface;
  float heatLevel() {
    float away = acos(clamp(dot(normalize(vSurface), uImpactDir), -1.0, 1.0)) / (0.2 + 2.0 * uHeat * uHeat);
    return clamp(uHeat * uHeat * uHeat + sqrt(uHeat) * exp(-away * away), 0.0, 1.0);
  }
`;

const HEAT_NOISE_CHUNK = /* glsl */ `
  uniform float uCrust;
  float heatHash(vec3 p) {
    p = fract(p * 0.3183 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float heatNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(heatHash(i), heatHash(i + vec3(1, 0, 0)), f.x),
          mix(heatHash(i + vec3(0, 1, 0)), heatHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(heatHash(i + vec3(0, 0, 1)), heatHash(i + vec3(1, 0, 1)), f.x),
          mix(heatHash(i + vec3(0, 1, 1)), heatHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

/**
 * Extends a lit planet material: night-side emissive (city lights) fades out in daylight,
 * bodies with air get a sunlit haze towards the limb, and impacts leave a molten, slowly cooling surface.
 */
export function applyPlanetShading(
  material: THREE.MeshStandardMaterial,
  haze: THREE.Color | null,
  heat: HeatUniforms
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = { value: haze ?? new THREE.Color(0, 0, 0) };
    Object.assign(shader.uniforms, heat);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSurface;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform vec3 uHaze;\n${HEAT_LEVEL_CHUNK}${HEAT_NOISE_CHUNK}\nvoid main() {`)
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        vec3 dayColor = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02));
        float dayLight = max(dayColor.r, max(dayColor.g, dayColor.b));
        totalEmissiveRadiance *= 1.0 - smoothstep(0.01, 0.16, dayLight);
        float limb = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uHaze * pow(limb, 2.6) * min(dayLight, 1.0);
        if (uHeat > 0.0) {
          float level = heatLevel();
          vec3 p = normalize(vSurface);
          float broad = heatNoise(p * 5.0) * 0.65 + heatNoise(p * 11.0) * 0.35;
          float seams = 1.0 - abs(2.0 * heatNoise(p * 9.0 + broad * 3.0) - 1.0);
          float cracked = clamp(level * (0.55 + 0.6 * broad) + pow(seams, 5.0) * level * 0.7, 0.0, 1.0);
          // Cooler crust floats on the melt and closes over it as the body cools
          float melt = mix(level, cracked * smoothstep(0.0, 0.35, level + pow(seams, 5.0) * 0.5 - broad * 0.35), uCrust);
          vec3 ember = mix(vec3(0.3, 0.012, 0.0), vec3(1.0, 0.2, 0.02), smoothstep(0.05, 0.5, melt));
          ember = mix(ember, vec3(1.0, 0.5, 0.12), smoothstep(0.55, 1.0, melt));
          float scorch = 1.0 - 0.8 * smoothstep(0.0, 0.6, level);
          reflectedLight.directDiffuse *= scorch;
          reflectedLight.indirectDiffuse *= scorch;
          reflectedLight.directSpecular *= 1.0 - smoothstep(0.0, 0.3, level);
          totalEmissiveRadiance = totalEmissiveRadiance * scorch + ember * melt * mix(1.0, 0.55 + 0.75 * broad, uCrust) * 1.3;
        }`
      );
  };
  material.customProgramCacheKey = () => 'cosmoforge-planet';
}

/** Thin halo outside the planet's edge: brightest at the surface, gone at the shell, dark at night. */
export function createAtmosphereMaterial(color: THREE.Color, shellScale: number, sun: SunUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uSun: sun,
      uLimb: { value: Math.sqrt(1 - 1 / (shellScale * shellScale)) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSun;
      uniform float uLimb;
      varying vec3 vN;
      varying vec3 vWorld;
      void main() {
        vec3 n = normalize(vN);
        vec3 view = normalize(cameraPosition - vWorld);
        float depth = clamp(-dot(n, view) / uLimb, 0.0, 1.0);
        float day = smoothstep(-0.3, 0.45, dot(n, uSun));
        gl_FragColor = vec4(uColor * pow(depth, 2.4) * day, 1.0);
        ${OUTPUT_CHUNKS}
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/** Ring lit by the sun, with the planet's shadow falling across it. Expects uv.x = inner..outer. */
export function createRingMaterial(map: THREE.Texture, tint: THREE.Color, sun: SunUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uTint: { value: tint }, uSun: sun },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vRel;
      void main() {
        vUv = uv;
        // Offset from the planet centre, in planet radii
        vRel = mat3(modelMatrix) * position / length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vRel;
      void main() {
        vec4 tex = texture2D(uMap, vec2(vUv.x, 0.5));
        float along = dot(vRel, uSun);
        float off = length(vRel - uSun * along);
        float shadow = along < 0.0 ? smoothstep(0.94, 1.04, off) : 1.0;
        gl_FragColor = vec4(tex.rgb * uTint * (0.05 + 0.95 * shadow), tex.a);
        ${OUTPUT_CHUNKS}
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}

/** Star surface with slowly churning granulation and natural limb darkening. */
export function createStarMaterial(
  map: THREE.Texture,
  time: { value: number },
  edge: THREE.Color,
  heat: HeatUniforms
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uTime: time,
      uEdge: { value: edge },
      uHeat: heat.uHeat,
      uImpactDir: heat.uImpactDir,
    },
    vertexShader: /* glsl */ `
      varying vec3 vSurface;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vSurface = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${HEAT_LEVEL_CHUNK}
      uniform sampler2D uMap;
      uniform float uTime;
      uniform vec3 uEdge;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vec2 wobble = 0.004 * vec2(sin(uTime * 0.5 + vUv.y * 40.0), cos(uTime * 0.4 + vUv.x * 50.0));
        vec3 a = texture2D(uMap, vUv + wobble).rgb;
        vec3 b = texture2D(uMap, vUv - wobble * 1.7).rgb;
        vec3 surface = mix(a, b, 0.5 + 0.5 * sin(uTime * 0.6));
        float mu = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
        vec3 col = surface * mix(uEdge, vec3(1.0), pow(mu, 0.55)) * (0.55 + 0.75 * mu);
        if (uHeat > 0.0) col += vec3(1.0, 0.9, 0.75) * heatLevel() * 0.9;
        gl_FragColor = vec4(col * 1.35, 1.0);
        ${OUTPUT_CHUNKS}
      }
    `,
  });
}

/** Hot gas spiralling into a black hole; the side moving towards the viewer is brighter. */
export function createAccretionDiskMaterial(time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vFlow;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vFlow = normalize(mat3(modelMatrix) * vec3(position.z, 0.0, -position.x));
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vFlow;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        // Wrap the angular axis (16 cells) so the disk has no seam
        float x0 = mod(i.x, 16.0);
        float x1 = mod(i.x + 1.0, 16.0);
        return mix(mix(hash(vec2(x0, i.y)), hash(vec2(x1, i.y)), f.x),
                   mix(hash(vec2(x0, i.y + 1.0)), hash(vec2(x1, i.y + 1.0)), f.x), f.y);
      }
      void main() {
        float r = vUv.x;
        float swirl = vUv.y * 16.0 - r * 7.0;
        float streaks = noise(vec2(swirl + uTime * 0.8, r * 26.0)) * 0.6
                      + noise(vec2(swirl * 1.0 + uTime * 0.5 + 5.0, r * 60.0)) * 0.4;
        vec3 hot = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.48, 0.12), smoothstep(0.0, 0.45, r));
        hot = mix(hot, vec3(0.55, 0.1, 0.02), smoothstep(0.4, 1.0, r));
        float fade = smoothstep(0.0, 0.05, r) * pow(1.0 - r, 1.5);
        float doppler = 1.0 + 0.65 * dot(vFlow, normalize(cameraPosition - vWorld));
        float glow = fade * (0.35 + 1.1 * streaks) * pow(doppler, 2.5);
        gl_FragColor = vec4(hot * glow * 0.95, clamp(glow * 1.4, 0.0, 1.0));
        ${OUTPUT_CHUNKS}
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}

/** Pulsar beam: brightest at the cone's tip, fading with distance and towards its edges. */
export function createBeamMaterial(color: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color } },
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vAlong = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        float core = pow(abs(dot(normalize(vN), normalize(vView))), 2.5);
        gl_FragColor = vec4(uColor * core * pow(vAlong, 2.0) * 0.7, 1.0);
        ${OUTPUT_CHUNKS}
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export interface CometTails {
  group: THREE.Group;
  /** `activity` (0 to 1) is how strongly sunlight boils the ice; directions are in world space. */
  update: (awayFromSun: THREE.Vector3, motion: THREE.Vector3, activity: number) => void;
}

/** A straight blue gas tail blown directly away from the star, and a wide dusty one that trails behind. */
export function createCometTails(): CometTails {
  const group = new THREE.Group();
  const createTail = (radius: number, color: THREE.Color) => {
    const geo = new THREE.ConeGeometry(radius, 1, 24, 1, true);
    geo.translate(0, -0.5, 0); // Narrow end at the comet
    const mesh = new THREE.Mesh(geo, createBeamMaterial(color));
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const gas = createTail(1, new THREE.Color(0.3, 0.65, 1.0));
  const dust = createTail(2.4, new THREE.Color(1.0, 0.85, 0.62));
  const down = new THREE.Vector3(0, -1, 0);
  const dir = new THREE.Vector3();

  return {
    group,
    update: (awayFromSun, motion, activity) => {
      const width = 0.45 + 0.75 * activity;
      gas.quaternion.setFromUnitVectors(down, awayFromSun);
      gas.scale.set(width, 2 + 22 * activity, width);
      dir.copy(awayFromSun).addScaledVector(motion, -0.35).normalize();
      dust.quaternion.setFromUnitVectors(down, dir);
      dust.scale.set(width, 1.5 + 13 * activity, width);
    },
  };
}

/** Flat ring in the XZ plane with uv.x running from the inner to the outer edge. */
export function createRadialRingGeometry(inner: number, outer: number, segments: number): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(inner, outer, segments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const perRow = segments + 1;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, i < perRow ? 0 : 1, (i % perRow) / segments);
  }
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Lumpy, elongated rock shared by all asteroids. */
export function createAsteroidGeometry(detail: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const bump =
      0.84 +
      0.11 * Math.sin(p.x * 3.1 + 1.3) * Math.cos(p.y * 2.7) +
      0.08 * Math.sin(p.z * 4.7 + p.y * 3.3) +
      0.04 * Math.sin(p.x * 9.1 + p.z * 7.7);
    pos.setXYZ(i, p.x * bump * 1.12, p.y * bump * 0.82, p.z * bump * 0.92);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Star backdrop: realistic star colours and brightness spread, denser along the Milky Way. */
export function createStarfield(count: number, pixelRatio: number): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const tints = [
    [0.68, 0.79, 1.0],
    [0.85, 0.91, 1.0],
    [1.0, 1.0, 1.0],
    [1.0, 0.95, 0.85],
    [1.0, 0.82, 0.62],
  ];
  const dir = new THREE.Vector3();
  const tilt = new THREE.Euler(...MILKY_WAY_TILT);

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const inBand = i % 5 < 3;
    const y = inBand ? (Math.random() + Math.random() + Math.random() - 1.5) * 0.28 : Math.random() * 2 - 1;
    const flat = Math.sqrt(1 - y * y);
    dir.set(Math.cos(theta) * flat, y, Math.sin(theta) * flat).applyEuler(tilt);
    dir.multiplyScalar(1800).toArray(positions, i * 3);

    // Many faint stars, few bright ones
    const magnitude = Math.pow(Math.random(), inBand ? 7 : 5);
    const brightness = 0.4 + 0.6 * magnitude;
    const tint = tints[Math.floor(Math.random() * tints.length)];
    colors[i * 3] = tint[0] * brightness;
    colors[i * 3 + 1] = tint[1] * brightness;
    colors[i * 3 + 2] = tint[2] * brightness;
    sizes[i] = (1.7 + 2.8 * magnitude) * pixelRatio;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aSize;
      varying vec3 vColor;
      void main() {
        vColor = color;
        gl_PointSize = aSize;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor, 1.0 - smoothstep(0.35, 1.0, d));
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -1;
  return points;
}

const MILKY_WAY_TILT: [number, number, number] = [0.95, 0, 0.45];

/** Night sky with a faint Milky Way, on a sphere that follows the camera. */
export function createMilkyWay(map: THREE.Texture): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1900, 32, 24),
    new THREE.MeshBasicMaterial({
      map,
      side: THREE.BackSide,
      // Drawn first as an opaque backdrop: much cheaper than blending the whole screen
      depthTest: false,
      depthWrite: false,
      fog: false,
    })
  );
  mesh.rotation.set(...MILKY_WAY_TILT);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}
