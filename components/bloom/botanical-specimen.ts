import * as THREE from 'three';
import type { BloomTheme, FlowerType } from '../../lib/bloom-data';

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
const mix = THREE.MathUtils.lerp;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function clampProgress(p: number) {
  return Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
}

function ease(from: number, to: number, p: number) {
  const t = clampProgress((p - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function noise(i: number) {
  const x = Math.sin(i * 78.233 + 41.65) * 43758.5453;
  return x - Math.floor(x);
}

const pigments: Record<FlowerType, readonly [string, string, string]> = {
  rose: ['#400e21', '#96213e', '#d25b70'],
  sunflower: ['#985013', '#e7a535', '#ffd878'],
  lotus: ['#ad5666', '#f6d9c6', '#d97d93'],
  sakura: ['#a63452', '#e9a4a9', '#fff0dc'],
};

const gels: Record<Exclude<BloomTheme, 'default'>, string> = {
  midnight_velvet: '#815571',
  gold_leaf: '#c39553',
  aurora: '#738d88',
  obsidian_ink: '#8e8b8b',
};

function coloring(type: FlowerType, theme: BloomTheme) {
  return pigments[type].map((color, i) => {
    const pigment = new THREE.Color(color);
    return theme === 'default' ? pigment : pigment.lerp(new THREE.Color(gels[theme]), i === 1 ? 0.21 : 0.12);
  });
}

type Surface = (u: number, v: number) => [number, number, number];

function sheet(surface: Surface, shade: (u: number, v: number) => THREE.Color, rows = 23, columns = 12) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const u = row / rows;
    for (let col = 0; col <= columns; col++) {
      const v = 2 * col / columns - 1;
      positions.push(...surface(u, v));
      shade(u, v).toArray(colors, colors.length);
      if (row && col) {
        const i = row * (columns + 1) + col;
        indices.push(i - columns - 2, i, i - columns - 1, i - columns - 2, i - 1, i);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

interface WhorlOptions {
  count: number;
  radius: number;
  length: number;
  width: number;
  rise: number;
  offset: number;
  delay: number;
  bud: number;
  layer: number;
}

function unfolded(type: FlowerType, o: WhorlOptions): Surface {
  return (u, v) => {
    const lip = ease(0.67, 1, u);
    const span = Math.sin(Math.PI * (0.008 + u * 0.984));
    const edge = v * v;
    switch (type) {
      case 'rose': {
        const width = 0.008 + Math.pow(span, 0.65) * o.width * (0.64 + u * 0.74) + lip * o.width * 0.13;
        const curl = lip * (0.06 + o.layer * 0.16);
        const rim = Math.sin(v * 5.4 + o.offset + u * 4) * 0.046 * lip;
        return [v * width + u * u * o.width * 0.25, u * o.rise + 0.15 * span + edge * span * 0.16 - curl + rim, u * o.length + lip * o.layer * 0.10 - edge * u * 0.15];
      }
      case 'sunflower': {
        const width = 0.005 + Math.pow(span, 0.61) * o.width * (1.1 - 0.37 * u);
        return [v * width + (u * u * 0.14 - u * 0.028) * (o.layer ? 1 : -0.55), u * o.rise + span * 0.13 + edge * span * 0.055 + v * u * u * 0.055 - lip * 0.075, u * o.length + edge * span * 0.025];
      }
      case 'lotus': {
        const width = 0.005 + Math.pow(span, 0.94) * o.width * (0.92 + u * 0.27);
        return [v * width + u * u * 0.055, o.rise * Math.pow(u, 1.63) + edge * span * o.width * 0.37 - lip * o.layer * 0.06, o.length * Math.sin(u * 1.64) - edge * span * 0.07];
      }
      case 'sakura': {
        const width = 0.008 + o.width * Math.pow(Math.sin(u * 2.39), 0.63) * (0.51 + u * 0.57);
        const notch = lip * (Math.exp(-v * v * 31) * 0.103 + Math.pow(Math.abs(v), 3) * 0.132);
        return [v * width + u * 0.009, u * o.rise + edge * span * 0.038 + lip * (edge - 0.4) * 0.04, u * o.length - notch];
      }
    }
  };
}

function folded(type: FlowerType, o: WhorlOptions): Surface {
  return (u, v) => {
    const envelope = Math.sin(Math.PI * (0.013 + u * 0.976));
    const tucked = Math.pow(u, 5);
    const trim = type === 'sakura' ? 0.71 : 1;
    const width = 0.008 + Math.pow(envelope, 0.76) * Math.min(o.width * 0.65, 0.25) * trim;
    return [v * width + u * u * o.bud * 0.17, u * o.bud - v * v * tucked * o.bud * 0.11, envelope * o.bud * 0.36 - tucked * o.bud * 0.095 - v * v * envelope * o.bud * 0.12];
  };
}

function whorl(type: FlowerType, o: WhorlOptions, colors: THREE.Color[], material: THREE.Material) {
  const paint = (u: number, v: number) => colors[0].clone()
    .lerp(colors[1], ease(0.01, type === 'lotus' ? 0.36 : 0.57, u))
    .lerp(colors[2], ease(type === 'lotus' ? 0.68 : 0.35, 1, u) * (0.59 + v * v * 0.33))
    .multiplyScalar(1 + Math.cos(v * (type === 'sunflower' ? 21 : 14) + u * 2.7) * 0.045 * Math.sin(Math.PI * u));
  const geometry = sheet(folded(type, o), paint);
  const open = sheet(unfolded(type, o), paint);
  // Absolute morph targets keep the petal bases pinned while the surface unrolls.
  geometry.morphAttributes.position = [open.getAttribute('position')];
  geometry.morphAttributes.normal = [open.getAttribute('normal')];
  open.dispose();
  const mesh = new THREE.InstancedMesh(geometry, material, o.count);
  mesh.name = `${type} petals`;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const influence = new THREE.Mesh(geometry, material);
  const offsets = Array.from({ length: o.count }, (_, i) => {
    const n = i + 31 * o.offset;
    mesh.setColorAt(i, new THREE.Color().setScalar(0.76 + noise(n + 18) * 0.28));
    return { angle: (i * TAU) / o.count + o.offset + (noise(n) - 0.5) * 0.18,
      length: 0.91 + noise(n + 4) * 0.22, width: 0.88 + noise(n + 7) * 0.22,
      roll: (noise(n + 12) - 0.5) * 0.26, delay: noise(n + 11) * 0.038 };
  });
  return {
    mesh,
    pose(p: number, localDelay = 0) {
      offsets.forEach((part, i) => {
        const delay = o.delay + part.delay + localDelay;
        const t = ease(0.28 + delay, 0.53 + delay, p);
        const angle = part.angle - (1 - t) * (type === 'rose' ? 0.32 : 0.12);
        const radius = mix(type === 'sakura' ? 0.045 : 0.08 + o.radius * 0.23, o.radius, t);
        dummy.position.set(Math.sin(angle) * radius, -o.layer * 0.033 + (1 - t) * o.layer * -0.047, Math.cos(angle) * radius);
        dummy.rotation.set(part.roll * (0.35 + 0.65 * t), angle, part.roll * t, 'YXZ');
        dummy.scale.set(part.width, part.length, part.length);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        influence.morphTargetInfluences![0] = t;
        mesh.setMorphAt(i, influence);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
    },
  };
}

function taper(points: THREE.Vector3[], start: number, end: number, material: THREE.Material, bark = false) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = Math.max(12, points.length * 6);
  const sides = 9;
  const frames = curve.computeFrenetFrames(segments, false);
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const positions = geometry.getAttribute('position');
  const colors = [];
  const point = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const center = curve.getPointAt(t);
    for (let j = 0; j <= sides; j++) {
      const index = i * (sides + 1) + j;
      const angle = j / sides * TAU;
      const ridge = bark ? 1 + 0.13 * Math.sin(angle * 5 + i * 0.53) + 0.08 * Math.cos(angle * 3 - i * 0.34) : 1;
      const radius = mix(start, end, t) * ridge;
      point.copy(center).addScaledVector(frames.normals[i], -Math.cos(angle) * radius).addScaledVector(frames.binormals[i], Math.sin(angle) * radius);
      positions.setXYZ(index, point.x, point.y, point.z);
      const tint = 0.8 + 0.13 * Math.sin(angle * 3 - t * 5) + (bark ? 0.2 : 0.09) * noise(i * 7 + (j % sides));
      colors.push(tint, tint, tint);
    }
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, curve };
}

function leaf(parent: THREE.Group, origin: THREE.Vector3, angle: number, length: number, width: number, type: FlowerType, material: THREE.Material, veins: THREE.Material) {
  const base = new THREE.Color('#65804a');
  const edge = new THREE.Color('#243d26');
  const pad = type === 'lotus';
  const surface: Surface = (u, v) => {
    const span = Math.sin(Math.PI * (0.006 + u * 0.988));
    const serration = pad ? 1 : 1 + 0.052 * Math.sin(u * Math.PI * (type === 'rose' ? 44 : 27));
    return [v * width * Math.pow(span, pad ? 0.56 : 0.87) * serration,
      0.27 * span - (pad ? -0.12 : 0.14) * v * v * span + 0.07 * v * u,
      u * length - 0.12 * v * v * span];
  };
  const mesh = new THREE.Mesh(sheet(surface, (u, v) => base.clone().lerp(edge, Math.abs(v) * 0.71 + u * 0.18), 28, 10), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const shoot = new THREE.Group();
  shoot.position.copy(origin);
  shoot.rotation.set(0.04, angle, 0, 'YXZ');
  shoot.add(mesh);
  const veinPoints = [0.02, 0.27, 0.5, 0.75, 0.96].map((u) => {
    const [x, y, z] = surface(u, 0);
    return v3(x, y + 0.009, z);
  });
  shoot.add(taper(veinPoints, 0.015, 0.003, veins).mesh);
  parent.add(shoot);
  return shoot;
}

function sepalCup(head: THREE.Group, material: THREE.Material, radius: number, count: number, length: number) {
  const bright = new THREE.Color('#667746');
  const root = new THREE.Color('#34412a');
  const geometry = sheet((u, v) => [v * (0.007 + radius * 0.58 * Math.sin(Math.PI * u)), -Math.sin(u * Math.PI) * 0.14 + u * 0.16, u * length],
    (u, v) => root.clone().lerp(bright, u * 0.66 + 0.16 * (1 - Math.abs(v))), 12, 6);
  const calyx = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = (TAU * i) / count;
    dummy.rotation.y = angle;
    dummy.position.set(Math.sin(angle) * radius, -0.095, Math.cos(angle) * radius);
    dummy.updateMatrix();
    calyx.setMatrixAt(i, dummy.matrix);
  }
  calyx.castShadow = true;
  calyx.receiveShadow = true;
  head.add(calyx);
  return calyx;
}

function sunflowerDisk() {
  const group = new THREE.Group();
  const geometry = new THREE.LatheGeometry([[0, -0.14], [0.29, -0.12], [0.62, -0.045], [0.70, 0.055], [0.60, 0.16], [0.43, 0.20], [0, 0.23]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const disk = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#55311a', roughness: 0.94 }));
  disk.castShadow = true;
  disk.receiveShadow = true;
  group.add(disk);
  const count = 521;
  const seeds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.82 }), count);
  const pollen = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#c17e37', roughness: 0.73 }), count);
  const dummy = new THREE.Object3D();
  const coal = new THREE.Color('#2e170f');
  const copper = new THREE.Color('#9a6134');
  for (let i = 0; i < count; i++) {
    const r = 0.676 * Math.sqrt((i + 0.45) / count);
    const a = i * GOLDEN_ANGLE;
    const y = 0.243 - 0.21 * (r / 0.676) ** 2.8;
    dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    dummy.rotation.set(0.2, -a, 0.2, 'YXZ');
    dummy.scale.set(0.027, 0.041 + noise(i) * 0.025, 0.018);
    dummy.updateMatrix();
    seeds.setMatrixAt(i, dummy.matrix);
    seeds.setColorAt(i, coal.clone().lerp(copper, 0.20 + r * 0.40 + noise(i + 97) * 0.42));
    dummy.position.y += 0.039 + noise(i) * 0.024;
    dummy.scale.set(0.011, 0.012, 0.010);
    dummy.updateMatrix();
    pollen.setMatrixAt(i, dummy.matrix);
  }
  seeds.receiveShadow = true;
  pollen.receiveShadow = true;
  group.add(seeds, pollen);
  return group;
}

function lotusPod() {
  const group = new THREE.Group();
  const pod = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.04], [0.13, 0.06], [0.21, 0.18], [0.34, 0.38], [0.33, 0.43], [0.24, 0.46], [0, 0.47]].map(([r, y]) => new THREE.Vector2(r, y)), 36),
    new THREE.MeshStandardMaterial({ color: '#bb9238', roughness: 0.82 }));
  pod.castShadow = true;
  pod.receiveShadow = true;
  const holes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshStandardMaterial({ color: '#69512a', roughness: 0.82 }), 17);
  const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshStandardMaterial({ color: '#d6b967', roughness: 0.72 }), 17);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < holes.count; i++) {
    const a = i * GOLDEN_ANGLE;
    const r = 0.286 * Math.sqrt((i + 0.3) / holes.count);
    dummy.position.set(Math.cos(a) * r, 0.467 - r * r * 0.26, Math.sin(a) * r);
    dummy.scale.set(0.036, 0.012, 0.032);
    dummy.updateMatrix();
    holes.setMatrixAt(i, dummy.matrix);
    dummy.position.y += 0.01;
    dummy.scale.multiplyScalar(0.56);
    dummy.updateMatrix();
    eyes.setMatrixAt(i, dummy.matrix);
  }
  holes.receiveShadow = true;
  eyes.receiveShadow = true;
  group.add(pod, holes, eyes);
  return group;
}

function stamens(count: number, radius: number, length: number, filament: THREE.Material, anther: THREE.Material) {
  const group = new THREE.Group();
  const shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.57, 1, 1, 5), filament, count);
  const tips = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), anther, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = i * GOLDEN_ANGLE;
    const r = radius * (0.58 + Math.sqrt((i + 0.5) / count) * 0.39);
    const start = v3(Math.sin(a) * r * 0.55, 0.03, Math.cos(a) * r * 0.55);
    const finish = v3(Math.sin(a) * r, 0.025 + length * (0.76 + noise(i) * 0.43), Math.cos(a) * r);
    const direction = finish.clone().sub(start);
    const gauge = 0.006 + length * 0.011;
    dummy.position.copy(start).addScaledVector(direction, 0.5);
    dummy.quaternion.setFromUnitVectors(UP, direction.clone().normalize());
    dummy.scale.set(gauge, direction.length(), gauge);
    dummy.updateMatrix();
    shafts.setMatrixAt(i, dummy.matrix);
    dummy.position.copy(finish);
    dummy.scale.set(gauge * 2.4, gauge * 2.1, gauge * 2.0);
    dummy.updateMatrix();
    tips.setMatrixAt(i, dummy.matrix);
  }
  group.add(shafts, tips);
  return group;
}

const whorls: Record<Exclude<FlowerType, 'sakura'>, WhorlOptions[]> = {
  rose: [
    { count: 8, radius: 0.24, length: 1.04, width: 0.52, rise: 0.28, offset: 0.14, delay: 0, bud: 0.65, layer: 1 },
    { count: 9, radius: 0.2, length: 0.83, width: 0.36, rise: 0.43, offset: 0.49, delay: 0.025, bud: 0.71, layer: 0.74 },
    { count: 8, radius: 0.16, length: 0.63, width: 0.29, rise: 0.59, offset: 0.69, delay: 0.057, bud: 0.74, layer: 0.47 },
    { count: 6, radius: 0.12, length: 0.4, width: 0.21, rise: 0.67, offset: 0.21, delay: 0.071, bud: 0.77, layer: 0.24 },
    { count: 5, radius: 0.064, length: 0.19, width: 0.16, rise: 0.72, offset: 0.88, delay: 0.09, bud: 0.79, layer: 0.03 },
  ],
  sunflower: [
    { count: 23, radius: 0.53, length: 1.06, width: 0.128, rise: -0.13, offset: 0.18, delay: 0.016, bud: 0.63, layer: 1 },
    { count: 19, radius: 0.55, length: 0.86, width: 0.147, rise: 0.023, offset: 0.31, delay: 0.049, bud: 0.62, layer: 0.28 },
  ],
  lotus: [
    { count: 10, radius: 0.17, length: 1.36, width: 0.375, rise: 0.52, offset: 0.09, delay: 0, bud: 0.74, layer: 1 },
    { count: 10, radius: 0.12, length: 1.09, width: 0.315, rise: 0.71, offset: 0.39, delay: 0.029, bud: 0.79, layer: 0.59 },
    { count: 9, radius: 0.09, length: 0.73, width: 0.225, rise: 0.81, offset: 0.57, delay: 0.057, bud: 0.84, layer: 0.22 },
  ],
};

export function buildSpecimen(type: FlowerType, theme: BloomTheme) {
  const root = new THREE.Group();
  const foliage = new THREE.Group();
  root.add(foliage);
  const petalMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.72, sheen: 0.32,
    sheenColor: '#e5a18b', sheenRoughness: 0.72, specularIntensity: 0.41,
  });
  const leafMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.68 });
  const stemMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, color: type === 'sakura' ? '#644532' : '#526044', roughness: 0.86 });
  const filament = new THREE.MeshStandardMaterial({ color: type === 'sakura' ? '#d58988' : '#f3bc57', roughness: 0.79 });
  const anther = new THREE.MeshStandardMaterial({ color: '#dcab58', roughness: 0.74 });
  const tones = coloring(type, theme);
  const actions: ((p: number) => void)[] = [];

  if (type === 'sakura') {
    const branch = taper([v3(-1.88, 0.03, -0.18), v3(-1.52, 0.90, -0.12), v3(-0.70, 1.74, 0.05), v3(0.37, 2.43, -0.15), v3(1.12, 3.24, 0.04), v3(1.80, 3.68, -0.19)], 0.124, 0.027, stemMaterial, true);
    foliage.add(branch.mesh);
    const placements = [
      { at: 0.33, end: v3(-1.34, 2.10, 0.40), scale: 0.80, tilt: 0.80, turn: -0.16 },
      { at: 0.45, end: v3(-0.42, 2.86, 0.35), scale: 1.10, tilt: 0.91, turn: 0.13 },
      { at: 0.52, end: v3(0.32, 2.14, 0.54), scale: 0.86, tilt: 1.10, turn: -0.32 },
      { at: 0.65, end: v3(0.75, 3.14, 0.41), scale: 1.18, tilt: 0.83, turn: -0.07 },
      { at: 0.74, end: v3(1.52, 2.80, 0.36), scale: 0.79, tilt: 1.03, turn: 0.25 },
      { at: 0.84, end: v3(1.21, 3.70, 0.34), scale: 0.80, tilt: 0.91, turn: 0.07 },
      { at: 0.92, end: v3(1.91, 3.58, 0.03), scale: 0.63, tilt: 0.65, turn: -0.37 },
    ];
    for (const [i, part] of placements.entries()) {
      const fork = branch.curve.getPointAt(part.at);
      const middle = fork.clone().lerp(part.end, 0.52).add(v3(-0.07, 0.02, -0.10));
      foliage.add(taper([fork, middle, part.end], 0.033, 0.012, stemMaterial, true).mesh);
      const head = new THREE.Group();
      head.position.copy(part.end);
      head.rotation.set(part.tilt, part.turn, 0, 'YXZ');
      head.scale.setScalar(part.scale);
      const petals = whorl(type, { count: 5, radius: 0.050, length: 0.50, width: 0.208, rise: 0.095, offset: i * 0.42, delay: 0, bud: 0.36, layer: 0 }, tones, petalMaterial);
      const center = stamens(16, 0.13, 0.116, filament, anther);
      const cup = sepalCup(head, leafMaterial, 0.048, 5, 0.105);
      head.add(petals.mesh, center);
      foliage.add(head);
      actions.push((p) => {
        const delay = i * 0.01;
        const t = ease(0.30 + delay, 0.58 + delay, p);
        petals.pose(p, delay);
        center.scale.setScalar(0.25 + t * 0.75);
        cup.scale.setScalar(0.79 + t * 0.21);
      });
    }
    const shoots = [
      leaf(foliage, branch.curve.getPointAt(0.25), -1.26, 0.52, 0.105, type, leafMaterial, stemMaterial),
      leaf(foliage, branch.curve.getPointAt(0.59), 1.13, 0.49, 0.108, type, leafMaterial, stemMaterial),
    ];
    actions.push((p) => {
      const t = ease(0.09, 0.42, p);
      foliage.scale.setScalar(0.84 + t * 0.16);
      shoots.forEach((shoot) => shoot.scale.setScalar(0.56 + t * 0.44));
    });
  } else {
    const stemTop = v3(type === 'lotus' ? -0.05 : 0.02, type === 'lotus' ? 3.09 : 3.25, 0.06);
    const stem = taper([v3(-0.37, 0.03, -0.02), v3(-0.31, 1.06, -0.06), v3(0.10, 2.20, -0.13), stemTop], type === 'sunflower' ? 0.103 : 0.070, 0.045, stemMaterial);
    foliage.add(stem.mesh);
    const head = new THREE.Group();
    root.add(head);
    const layers = whorls[type].map((config) => whorl(type, config, tones, petalMaterial));
    head.add(...layers.map((layer) => layer.mesh));
    const cup = sepalCup(head, leafMaterial, 0.15, type === 'sunflower' ? 11 : (type === 'lotus' ? 6 : 5), type === 'sunflower' ? 0.58 : 0.38);
    const center = type === 'sunflower' ? sunflowerDisk() : type === 'lotus' ? lotusPod() : null;
    if (center) head.add(center);
    const corolla = type === 'lotus' ? stamens(51, 0.39, 0.33, filament, anther) : null;
    if (corolla) head.add(corolla);
    const shoots = type === 'lotus' ? [
      leaf(foliage, stem.curve.getPointAt(0.29), -1.14, 1.53, 0.63, type, leafMaterial, stemMaterial),
      leaf(foliage, stem.curve.getPointAt(0.43), 1.66, 1.42, 0.61, type, leafMaterial, stemMaterial),
    ] : [
      leaf(foliage, stem.curve.getPointAt(0.40), -1.32, 1.36, type === 'rose' ? 0.27 : 0.43, type, leafMaterial, stemMaterial),
      leaf(foliage, stem.curve.getPointAt(0.57), 1.30, 1.14, type === 'rose' ? 0.24 : 0.36, type, leafMaterial, stemMaterial),
      leaf(foliage, stem.curve.getPointAt(0.25), 1.85, 0.86, type === 'rose' ? 0.19 : 0.27, type, leafMaterial, stemMaterial),
    ];
    actions.push((p) => {
      const growth = ease(0.035, 0.38, p);
      const settle = ease(0.35, 0.65, p);
      const stemScale = 0.82 + growth * 0.18;
      foliage.scale.y = stemScale;
      head.position.set(stemTop.x, stemTop.y * stemScale, stemTop.z);
      head.rotation.set((type === 'rose' ? 0.52 : type === 'sunflower' ? 0.81 : 0.31) + settle * 0.18, -0.16 + settle * 0.1, -0.075, 'YXZ');
      head.scale.setScalar(0.89 + growth * 0.11);
      const coreSize = 0.31 + ease(0.29, 0.60, p) * 0.69;
      center?.scale.setScalar(coreSize);
      corolla?.scale.setScalar(coreSize);
      cup.scale.set(0.62 + settle * 0.38, 1.0 - settle * 0.18, 0.62 + settle * 0.38);
      shoots.forEach((shoot, i) => {
        const leafGrowth = ease(0.05 + i * 0.045, 0.36 + i * 0.029, p);
        shoot.scale.setScalar(0.39 + leafGrowth * 0.61);
        shoot.rotation.x = -0.42 + leafGrowth * 0.35 + 0.08 * i;
      });
      layers.forEach((layer) => layer.pose(p));
    });
  }

  return {
    root,
    pose(progress: number) {
      const p = clampProgress(progress);
      actions.forEach((action) => action(p));
      const drift = ease(0.0, 0.66, p);
      root.rotation.set(0.035 - drift * 0.035, -0.12 + drift * 0.17, -0.035 + drift * 0.039);
    },
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>([petalMaterial, leafMaterial, stemMaterial, filament, anther]);
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        if (Array.isArray(object.material)) object.material.forEach((m) => materials.add(m));
        else materials.add(object.material);
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      root.clear();
    },
  };
}

export function frameSpecimen(camera: THREE.OrthographicCamera, flowerType: FlowerType, aspect: number, p: number) {
  const isBranch = flowerType === 'sakura';
  const angle = mix(-0.17, 0.09, ease(0.19, 0.72, p));
  const width = isBranch ? 2.43 : 1.94;
  const halfHeight = Math.max(flowerType === 'sunflower' ? 2.78 : 2.63, width / aspect);
  camera.left = -halfHeight * aspect;
  camera.right = halfHeight * aspect;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  const centerY = isBranch ? 1.88 : 2.17;
  const distance = 8;
  camera.position.set(Math.sin(angle) * distance, centerY + (isBranch ? 1.82 : 2.92), Math.cos(angle) * distance);
  camera.lookAt(isBranch ? 0.02 : -0.02, centerY, 0.04);
  camera.updateProjectionMatrix();
}

export type SpecimenArrangement = 'single' | 'bouquet';

interface StemSlot {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  delay: number;
}

const BOUQUET_LAYOUTS: Record<FlowerType, StemSlot[]> = {
  rose: [
    { x: 0.0, y: 0.18, z: 0.08, rx: 0.04, ry: 0.0, rz: 0.0, scale: 1.0, delay: 0.0 },
    { x: -0.78, y: 0.02, z: 0.25, rx: 0.14, ry: -0.35, rz: 0.28, scale: 0.88, delay: 0.045 },
    { x: 0.78, y: 0.0, z: 0.2, rx: 0.12, ry: 0.38, rz: -0.27, scale: 0.9, delay: 0.075 },
    { x: -0.52, y: -0.08, z: -0.56, rx: -0.22, ry: -0.8, rz: 0.22, scale: 0.84, delay: 0.1 },
    { x: 0.56, y: -0.05, z: -0.52, rx: -0.2, ry: 0.75, rz: -0.24, scale: 0.86, delay: 0.12 },
    { x: -1.16, y: -0.22, z: -0.18, rx: -0.04, ry: -1.1, rz: 0.42, scale: 0.76, delay: 0.14 },
    { x: 1.14, y: -0.2, z: -0.12, rx: -0.02, ry: 1.05, rz: -0.4, scale: 0.78, delay: 0.155 },
  ],
  sunflower: [
    { x: 0.0, y: 0.22, z: 0.06, rx: 0.02, ry: 0.0, rz: 0.0, scale: 0.95, delay: 0.0 },
    { x: -0.96, y: -0.06, z: 0.28, rx: 0.16, ry: -0.32, rz: 0.31, scale: 0.78, delay: 0.05 },
    { x: 0.94, y: -0.04, z: 0.24, rx: 0.14, ry: 0.3, rz: -0.29, scale: 0.8, delay: 0.08 },
    { x: -0.58, y: -0.12, z: -0.62, rx: -0.22, ry: -0.7, rz: 0.24, scale: 0.72, delay: 0.11 },
    { x: 0.62, y: -0.1, z: -0.58, rx: -0.2, ry: 0.65, rz: -0.26, scale: 0.74, delay: 0.135 },
  ],
  lotus: [
    { x: 0.0, y: 0.2, z: 0.06, rx: 0.03, ry: 0.0, rz: 0.0, scale: 0.98, delay: 0.0 },
    { x: -0.88, y: -0.08, z: 0.24, rx: 0.14, ry: -0.4, rz: 0.27, scale: 0.82, delay: 0.05 },
    { x: 0.88, y: -0.05, z: 0.22, rx: 0.12, ry: 0.42, rz: -0.26, scale: 0.84, delay: 0.08 },
    { x: -0.52, y: -0.16, z: -0.55, rx: -0.18, ry: -0.9, rz: 0.2, scale: 0.76, delay: 0.11 },
    { x: 0.56, y: -0.14, z: -0.52, rx: -0.16, ry: 0.88, rz: -0.22, scale: 0.78, delay: 0.135 },
  ],
  sakura: [
    { x: 0.0, y: 0.0, z: 0.0, rx: 0.0, ry: -0.1, rz: 0.04, scale: 0.95, delay: 0.0 },
    { x: -0.32, y: -0.12, z: -0.28, rx: 0.06, ry: 0.95, rz: 0.18, scale: 0.82, delay: 0.06 },
    { x: 0.36, y: -0.08, z: 0.24, rx: -0.05, ry: -1.15, rz: -0.16, scale: 0.78, delay: 0.11 },
  ],
};

function buildBouquetWrap(theme: BloomTheme) {
  const wrapGroup = new THREE.Group();
  const wrapColor = theme === 'midnight_velvet' ? '#2c1f2f' : theme === 'gold_leaf' ? '#e7d5b2' : theme === 'obsidian_ink' ? '#2c2b2c' : '#e8dcc8';
  const ribbonColor = theme === 'gold_leaf' ? '#b88b43' : theme === 'aurora' ? '#2f7f78' : theme === 'obsidian_ink' ? '#8c8888' : '#7a3448';

  const paperMat = new THREE.MeshPhysicalMaterial({
    color: wrapColor,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.18,
    side: THREE.DoubleSide,
  });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: ribbonColor,
    roughness: 0.42,
    sheen: 0.55,
    sheenColor: '#f6d6cf',
  });

  // Tapered flared linen wrap collar hugging the stems
  const coneGeo = new THREE.CylinderGeometry(1.18, 0.34, 1.92, 32, 1, true);
  const cone = new THREE.Mesh(coneGeo, paperMat);
  cone.position.y = 0.98;
  cone.castShadow = true;
  cone.receiveShadow = true;

  // Inner overlapping fold sheet for a boutique hand-wrapped look
  const innerGeo = new THREE.CylinderGeometry(1.26, 0.38, 1.56, 28, 1, true, Math.PI * 0.15, Math.PI * 1.45);
  const inner = new THREE.Mesh(innerGeo, paperMat);
  inner.position.set(0, 1.24, -0.05);
  inner.rotation.y = 0.25;
  inner.rotation.x = -0.06;

  // Ribbon band around the waist
  const bandGeo = new THREE.TorusGeometry(0.41, 0.062, 14, 40);
  const band = new THREE.Mesh(bandGeo, ribbonMat);
  band.position.y = 0.78;
  band.rotation.x = Math.PI / 2;

  // Two soft ribbon bow loops
  const loopGeo = new THREE.TorusGeometry(0.22, 0.048, 10, 28, Math.PI * 1.65);
  const leftLoop = new THREE.Mesh(loopGeo, ribbonMat);
  leftLoop.position.set(-0.18, 0.78, 0.45);
  leftLoop.rotation.set(0.25, -0.25, 0.5);
  const rightLoop = new THREE.Mesh(loopGeo, ribbonMat);
  rightLoop.position.set(0.18, 0.78, 0.45);
  rightLoop.rotation.set(0.25, 0.25, Math.PI - 0.5);

  // Two trailing ribbon tails
  const tailGeo = new THREE.PlaneGeometry(0.11, 0.62);
  const leftTail = new THREE.Mesh(tailGeo, ribbonMat);
  leftTail.position.set(-0.08, 0.48, 0.46);
  leftTail.rotation.set(-0.18, 0, 0.2);
  const rightTail = new THREE.Mesh(tailGeo, ribbonMat);
  rightTail.position.set(0.09, 0.47, 0.47);
  rightTail.rotation.set(-0.16, 0, -0.24);

  wrapGroup.add(cone, inner, band, leftLoop, rightLoop, leftTail, rightTail);
  return {
    group: wrapGroup,
    dispose() {
      [coneGeo, innerGeo, bandGeo, loopGeo, tailGeo].forEach((g) => g.dispose());
      paperMat.dispose();
      ribbonMat.dispose();
    },
  };
}

/**
 * Builds a lush multi-stem 3D bouquet with staggered unfolding and a tied linen wrap.
 */
export function buildBouquet(type: FlowerType, theme: BloomTheme) {
  const root = new THREE.Group();
  const slots = BOUQUET_LAYOUTS[type];
  const specimens = slots.map((slot) => {
    const built = buildSpecimen(type, theme);
    const holder = new THREE.Group();
    holder.position.set(slot.x * 0.22, slot.y, slot.z * 0.22);
    holder.rotation.set(slot.rx, slot.ry, slot.rz, 'YXZ');
    holder.scale.setScalar(slot.scale);
    holder.add(built.root);
    root.add(holder);
    return { built, holder, slot };
  });

  const wrap = buildBouquetWrap(theme);
  wrap.group.position.set(0, -0.08, 0.04);
  root.add(wrap.group);

  return {
    root,
    pose(progress: number) {
      const p = clampProgress(progress);
      const wrapIn = ease(0.02, 0.34, p);
      wrap.group.scale.setScalar(0.86 + wrapIn * 0.14);
      for (const { built, holder, slot } of specimens) {
        const localP = clampProgress((p - slot.delay) / Math.max(0.2, 1 - slot.delay));
        built.pose(localP);
        const spread = ease(0.18 + slot.delay, 0.62 + slot.delay, p);
        holder.position.set(slot.x * (0.24 + spread * 0.44), slot.y, slot.z * (0.24 + spread * 0.44));
        holder.rotation.set(slot.rx * (0.45 + spread * 0.6), slot.ry, slot.rz * (0.45 + spread * 0.6), 'YXZ');
      }
    },
    dispose() {
      specimens.forEach(({ built }) => built.dispose());
      wrap.dispose();
      root.clear();
    },
  };
}

export function getPerspectiveTarget(flowerType: FlowerType, arrangement: SpecimenArrangement) {
  if (arrangement === 'bouquet') {
    return {
      target: new THREE.Vector3(0, flowerType === 'sakura' ? 2.15 : 2.38, 0),
      distance: flowerType === 'sakura' ? 8.8 : flowerType === 'sunflower' ? 7.8 : 7.2,
      minDistance: 3.4,
      maxDistance: 13.5,
      elevation: 0.36,
    };
  }
  const isBranch = flowerType === 'sakura';
  return {
    target: new THREE.Vector3(isBranch ? 0.02 : -0.02, isBranch ? 2.15 : 2.25, 0),
    distance: isBranch ? 7.4 : flowerType === 'sunflower' ? 6.8 : 6.1,
    minDistance: 2.8,
    maxDistance: 12,
    elevation: isBranch ? 0.25 : 0.42,
  };
}
