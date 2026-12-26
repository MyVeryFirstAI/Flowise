// Ground litter: pebbles, twigs and fallen leaves around the camera, so open ground close to the player is not a bare carpet.
// Pure decoration: no collision, no shadows, one instanced draw call of 8 triangles a piece, seeded by place (always the same
// stone in the same spot). createGroundLitter() → update(camera, quality) per frame; only cells that come into range are worked out.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';

const CELL = 1.0, SIZE = { low: 15, medium: 19, high: 27 }, MAX = 27 * 27;

/** Per biome: share of filled cells, share of stones / twigs / leaves among them and their colours. */
const LITTER = {
  meadow:   { fill: 0.5,  mix: [0.45, 0.2, 0.35],  stone: [0x6f675b, 0x8a8172], twig: 0x4a3524, leaf: [0x8f6a2c, 0x7a4a22, 0x9a8440] },
  forest:   { fill: 0.72, mix: [0.25, 0.35, 0.4],  stone: [0x4a4f50, 0x5d625f], twig: 0x3b2c20, leaf: [0x6d4a26, 0x59502a, 0x7c5a30] },
  marsh:    { fill: 0.5,  mix: [0.35, 0.45, 0.2],  stone: [0x44463c, 0x565848], twig: 0x382e22, leaf: [0x5a5228, 0x4c4a2a] },
  highland: { fill: 0.62, mix: [0.75, 0.15, 0.1],  stone: [0x5c5753, 0x726c66], twig: 0x463730, leaf: [0x74563c, 0x6a4a56] },
  mine:     { fill: 0.7,  mix: [0.92, 0.08, 0],    stone: [0x4c4036, 0x665648], twig: 0x4a3524, leaf: [0x4c4036] },
  mountain: { fill: 0.2,  mix: [0.94, 0.06, 0],    stone: [0x5a6068, 0x747b84], twig: 0x3f342b, leaf: [0x5a6068] },
  ruins:    { fill: 0.66, mix: [0.84, 0.1, 0.06],  stone: [0x6e6e70, 0x7d7c82], twig: 0x40352c, leaf: [0x5c4a34] },
  grove:    { fill: 0.6,  mix: [0.25, 0.15, 0.6],  stone: [0x5a625f, 0x707a76], twig: 0x3e3226, leaf: [0xc9a86a, 0xb98a5a, 0xd8c89a] },
  waste:    { fill: 0.16, mix: [1, 0, 0],          stone: [0x3f464f, 0x5a636e], twig: 0x3f342b, leaf: [0x3f464f] },
  citadel:  { fill: 0.42, mix: [1, 0, 0],          stone: [0x3a3644, 0x504a5c], twig: 0x3a3644, leaf: [0x3a3644] },
};

/** Uniform 0…1 from two integers and a salt. */
function hash(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createGroundLitter() {
  const geometry = new THREE.OctahedronGeometry(1, 0), P = geometry.attributes.position, N = geometry.attributes.normal;
  for (let i = 0; i < P.count; i++) {      // lit mostly from above like the ground they lie on: no black or glaring facets
    const x = P.getX(i) * 0.6, y = P.getY(i) * 0.6 + 0.9, z = P.getZ(i) * 0.6, l = Math.hypot(x, y, z);
    N.setXYZ(i, x / l, y / l, z / l);
  }
  const range = { value: 15 };
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRange = range;
    // shrink to nothing at the rim of the range, so nothing pops in
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRange;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  float litterFar = distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz, cameraPosition.xz);
  transformed *= 1.0 - smoothstep(uRange * 0.62, uRange, litterFar);`);
  };
  material.customProgramCacheKey = () => 'glut-litter';
  const mesh = new THREE.InstancedMesh(geometry, material, MAX);
  mesh.name = 'groundLitter';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);

  const m = new THREE.Matrix4(), quat = new THREE.Quaternion(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3();
  const normal = new THREE.Vector3(), color = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), LEAN = new THREE.Vector3(0.8, 0, 0.6);
  const cellX = new Int32Array(MAX), cellZ = new Int32Array(MAX);
  let level = null, n = 0, lastX = NaN, lastZ = NaN;

  /** Work out what lies in grid cell (i, j) and store it in `slot`. */
  function fill(slot, i, j, def) {
    const T = level.terrain, x = (i + hash(i, j, 1)) * CELL, z = (j + hash(i, j, 2)) * CELL;
    m.makeScale(0, 0, 0);
    const inside = x > 1 && z > 1 && x < T.size[0] - 1 && z < T.size[1] - 1;
    if (inside && hash(i, j, 3) < def.fill && T.waterDepthAt(x, z) <= 0 && T.slopeAt(x, z) < 0.9) {
      const path = T.controlAt(x, z, 0), pick = hash(i, j, 4), size = hash(i, j, 5);
      const kind = pick < def.mix[0] ? 0 : pick < def.mix[0] + def.mix[1] ? 1 : 2;
      const k = 1 - 0.45 * Math.min(1, Math.max(0, path)), yaw = hash(i, j, 6) * Math.PI * 2; let tilt = 0;     // trodden small on the path
      const list = kind === 0 ? def.stone : kind === 1 ? [def.twig] : def.leaf;
      color.setHex(list[Math.floor(hash(i, j, 7) * list.length)]).multiplyScalar(0.75 + 0.4 * hash(i, j, 8));
      if (kind === 0) { const r = (0.04 + 0.075 * size * size) * k; scale.set(r * (1 + 0.6 * hash(i, j, 9)), r * 0.85, r * 1.1); tilt = 0.35 + 0.5 * hash(i, j, 10); }
      else if (kind === 1) scale.set(0.02, 0.016, (0.16 + 0.24 * size) * k);
      else scale.set(0.045 + 0.03 * size, 0.008, 0.075 + 0.04 * size);
      level.normalAt(x, z, normal);
      quat.setFromUnitVectors(UP, normal).multiply(turn.setFromAxisAngle(UP, yaw));
      if (tilt) quat.multiply(turn.setFromAxisAngle(LEAN, tilt));                         // no two look like the same cut stone
      m.compose(at.set(x, level.coverAt(x, z) + scale.y * (kind === 0 ? 0.3 : 0.9), z), quat, scale);
      mesh.setColorAt(slot, color);
    }
    mesh.setMatrixAt(slot, m);
  }

  return {
    mesh,
    update(camera, quality) {
      const lv = G.level, size = SIZE[quality] ?? SIZE.medium;
      mesh.visible = !!lv?.terrain?.controlAt;
      if (!mesh.visible) return;
      if (mesh.parent !== G.scene) G.scene.add(mesh);
      const cx = Math.floor(camera.position.x / CELL), cz = Math.floor(camera.position.z / CELL);
      const fresh = lv !== level || size !== n;
      if (!fresh && cx === lastX && cz === lastZ) return;
      level = lv; n = size; lastX = cx; lastZ = cz;
      range.value = (size / 2 - 0.5) * CELL;
      const def = LITTER[lv.biome] ?? LITTER.meadow, half = size >> 1;
      let changed = false;
      for (let j = cz - half; j <= cz + half; j++) for (let i = cx - half; i <= cx + half; i++) {
        const slot = (((j % size) + size) % size) * size + (((i % size) + size) % size);
        if (!fresh && cellX[slot] === i && cellZ[slot] === j) continue;
        cellX[slot] = i; cellZ[slot] = j;
        fill(slot, i, j, def);
        changed = true;
      }
      mesh.count = size * size;
      if (changed) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); mesh.dispose(); level = null; },
  };
}
