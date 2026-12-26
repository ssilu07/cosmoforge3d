// ============================================================================
// CosmoForge Web: Impact Effects
// Fireball, sparks, molten rubble and shock ring, all sized by the collision itself.
// Purely visual: rubble never enters the gravity simulation.
// ============================================================================

import * as THREE from 'three';
import { createAsteroidGeometry } from './SpaceMaterials';

export interface ImpactEffectSpec {
  /** Direction from the centre of the struck body to the point of impact (radians). */
  angle: number;
  /** Drawn radius of the struck body. */
  bodyRadius: number;
  /** Drawn radius of the body that crashed into it. */
  impactorRadius: number;
  /** How violent the impact was, 0 to 1. */
  heat: number;
  impactorColor: string;
  /** Falling into a black hole: the wreck spirals in instead of bursting out. */
  isSwallowed: boolean;
  isMobile: boolean;
  glowTexture: THREE.Texture;
}

export interface ImpactEffect {
  /** Keep this centred on the struck body. */
  group: THREE.Group;
  /** Where the flash sits, relative to the group. */
  flashOffset: THREE.Vector3;
  /** Current brightness of the flash, 0 to 1. */
  flash: number;
  /** Advances by `dt` seconds; returns false once the effect is over. */
  update: (dt: number) => boolean;
}

const EMBER = new THREE.Color(0.9, 0.16, 0.03);
const WHITE = new THREE.Color(1, 1, 1);

export function createImpactEffect(spec: ImpactEffectSpec): ImpactEffect {
  return spec.isSwallowed ? createSwallowEffect(spec) : createBurstEffect(spec);
}

function createSparks(count: number, size: number, spec: ImpactEffectSpec): THREE.Points {
  const colors = new Float32Array(count * 3);
  const own = new THREE.Color(spec.impactorColor);
  const hot = new THREE.Color(1, 0.86, 0.6);
  const orange = new THREE.Color(1, 0.45, 0.1);
  for (let i = 0; i < count; i++) {
    const pick = Math.random();
    (pick < 0.45 ? hot : pick < 0.85 ? orange : own).toArray(colors, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      map: spec.glowTexture,
      size,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  points.frustumCulled = false;
  return points;
}

/** Ring that is brightest near its leading edge and fades out on both sides. */
function createSoftRingGeometry(segments: number): THREE.BufferGeometry {
  const inner = 0.55;
  const geo = new THREE.RingGeometry(inner, 1, segments, 6);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (1 - inner);
    colors.fill(t < 0.84 ? (t / 0.84) ** 2.5 : Math.max(0, 1 - t) / 0.16, i * 3, i * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function createBurstEffect(spec: ImpactEffectSpec): ImpactEffect {
  const { angle, bodyRadius, heat, isMobile } = spec;
  const group = new THREE.Group();
  const normal = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const contact = normal.clone().multiplyScalar(bodyRadius);

  // A bigger or more violent crash throws material further
  const reach = spec.impactorRadius * (0.8 + 1.7 * heat);
  const duration = 1.4 + 2.6 * heat;

  /** Ejecta leaves in a cone; the most violent impacts throw it in every direction. */
  const randomDirection = (out: THREE.Vector3): THREE.Vector3 =>
    out.randomDirection().addScaledVector(normal, 1.5 - 1.1 * heat).normalize();
  const dir = new THREE.Vector3();

  // Sparks
  const sparkCount = Math.round((60 + 440 * heat) * (isMobile ? 0.6 : 1));
  const sparks = createSparks(sparkCount, THREE.MathUtils.clamp(reach * 0.17, 0.45, 3), spec);
  const sparkPos = sparks.geometry.attributes.position as THREE.BufferAttribute;
  const sparkVel = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    randomDirection(dir);
    sparkPos.setXYZ(i, contact.x, contact.y, contact.z);
    dir.multiplyScalar(reach * (0.8 + 4.2 * Math.random() ** 2)).toArray(sparkVel, i * 3);
  }
  group.add(sparks);

  // Glowing rubble that cools as it flies; slower pieces fall back onto the surface
  const chunkCount = heat < 0.12 ? 0 : Math.round((4 + 22 * heat) * (isMobile ? 0.6 : 1));
  const chunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4a40, roughness: 1, emissive: 0xffffff });
  const chunks = new THREE.InstancedMesh(createAsteroidGeometry(7), chunkMat, chunkCount);
  chunks.frustumCulled = false;
  const pieces = Array.from({ length: chunkCount }, () => {
    randomDirection(dir);
    return {
      pos: contact.clone().addScaledVector(dir, spec.impactorRadius * 0.4),
      vel: dir.clone().multiplyScalar(reach * (0.7 + 2.2 * Math.random())),
      axis: new THREE.Vector3().randomDirection(),
      spin: 1 + Math.random() * 5,
      size: spec.impactorRadius * (0.05 + 0.17 * Math.random() ** 2),
      hasLanded: false,
    };
  });
  const pull = (reach * reach * 0.9) / Math.max(bodyRadius, 0.5);
  if (chunkCount > 0) group.add(chunks);

  // Fireball
  const fireballMat = new THREE.SpriteMaterial({
    map: spec.glowTexture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireball = new THREE.Sprite(fireballMat);
  fireball.position.copy(contact).addScaledVector(normal, spec.impactorRadius * 0.4);
  group.add(fireball);

  // Shock ring, spreading across the surface at the point of impact
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffb066,
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(createSoftRingGeometry(isMobile ? 48 : 80), ringMat);
  ring.position.copy(contact);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  group.add(ring);

  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  let age = 0;

  const effect: ImpactEffect = {
    group,
    flashOffset: contact.clone().addScaledVector(normal, spec.impactorRadius * 1.5),
    flash: 1,
    update: (dt) => {
      age += dt;
      const progress = age / duration;
      if (progress >= 1) return false;
      const fade = 1 - progress;

      // Drag in the expanding cloud: fast at first, then hanging
      const drag = Math.exp(-1.1 * dt);
      for (let i = 0; i < sparkCount; i++) {
        const o = i * 3;
        sparkPos.setXYZ(
          i,
          sparkPos.getX(i) + sparkVel[o] * dt,
          sparkPos.getY(i) + sparkVel[o + 1] * dt,
          sparkPos.getZ(i) + sparkVel[o + 2] * dt
        );
        sparkVel[o] *= drag;
        sparkVel[o + 1] *= drag;
        sparkVel[o + 2] *= drag;
      }
      sparkPos.needsUpdate = true;
      const sparkMat = sparks.material as THREE.PointsMaterial;
      sparkMat.color.copy(WHITE).lerp(EMBER, Math.min(1, progress * 1.4));
      sparkMat.opacity = fade;

      pieces.forEach((piece, i) => {
        const dist = piece.pos.length();
        if (dist < bodyRadius * 0.97 && piece.pos.dot(piece.vel) < 0) piece.hasLanded = true;
        if (!piece.hasLanded) {
          const near = bodyRadius / Math.max(dist, bodyRadius);
          piece.vel.addScaledVector(piece.pos, (-pull * near * near * dt) / Math.max(dist, 1e-3));
          piece.pos.addScaledVector(piece.vel, dt);
        }
        // Shrink away at the end instead of popping out of existence
        scale.setScalar(piece.hasLanded ? 0 : piece.size * Math.min(1, fade * 4));
        chunks.setMatrixAt(i, matrix.compose(piece.pos, turn.setFromAxisAngle(piece.axis, piece.spin * age), scale));
      });
      if (chunkCount > 0) chunks.instanceMatrix.needsUpdate = true;
      chunkMat.emissive.setRGB(1, 0.36, 0.07).lerp(EMBER, progress);
      chunkMat.emissiveIntensity = 1.1 * fade * fade;

      const burst = 1 - Math.exp(-age * 5);
      fireball.scale.setScalar(reach * (1.5 + 3.5 * burst));
      fireballMat.color.setRGB(1, 0.92, 0.75).lerp(EMBER, Math.min(1, age * 1.3));
      fireballMat.opacity = Math.exp(-age * (3.4 - 1.8 * heat));

      ring.scale.setScalar(reach * (0.4 + 4.2 * (1 - Math.exp(-age * 1.8))));
      ringMat.opacity = 0.6 * Math.exp(-age * 2.2);

      effect.flash = (0.25 + 0.75 * heat) * Math.exp(-age * 3.2);
      return true;
    },
  };
  effect.update(0);
  return effect;
}

/** The wreck is stretched into a stream that winds into the black hole, heating up on the way. */
function createSwallowEffect(spec: ImpactEffectSpec): ImpactEffect {
  const { angle, bodyRadius, impactorRadius, isMobile } = spec;
  const group = new THREE.Group();
  const count = isMobile ? 110 : 240;
  const duration = 2.4;
  const stream = createSparks(count, THREE.MathUtils.clamp(impactorRadius * 0.45, 0.7, 3.5), spec);
  const pos = stream.geometry.attributes.position as THREE.BufferAttribute;
  const particles = Array.from({ length: count }, () => {
    const lag = Math.random();
    return {
      lag,
      radius: bodyRadius * (1.5 + 1.4 * lag) + impactorRadius * 0.4 * Math.random(),
      angle: angle - lag * 1.1 + (Math.random() - 0.5) * 0.25,
      height: (Math.random() - 0.5) * impactorRadius * 0.35,
    };
  });
  group.add(stream);

  let age = 0;
  const effect: ImpactEffect = {
    group,
    flashOffset: new THREE.Vector3(Math.cos(angle), 0.4, Math.sin(angle)).multiplyScalar(bodyRadius * 1.8),
    flash: 0,
    update: (dt) => {
      age += dt;
      const progress = age / duration;
      if (progress >= 1) return false;
      particles.forEach((p, i) => {
        // The leading end of the stream goes in first
        const fall = THREE.MathUtils.clamp(progress * 1.7 - p.lag * 0.7, 0, 1);
        const radius = p.radius * (1 - fall ** 2) + bodyRadius * 0.6 * fall ** 2;
        const a = p.angle + 7 * fall ** 1.6;
        pos.setXYZ(i, Math.cos(a) * radius, p.height * (1 - fall), Math.sin(a) * radius);
      });
      pos.needsUpdate = true;
      const mat = stream.material as THREE.PointsMaterial;
      mat.color.copy(EMBER).lerp(WHITE, Math.min(1, progress * 2));
      mat.opacity = Math.min(1, (1 - progress) * 3);
      effect.flash = 0.5 * Math.sin(Math.PI * progress);
      return true;
    },
  };
  effect.update(0);
  return effect;
}
