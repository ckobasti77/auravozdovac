/**
 * merge-static.ts — collapse a static glTF scene into one mesh per material.
 *
 * aura-vozdovac.glb ships 218 meshes (one per Blender object/material slot).
 * Rendered as-is that is 218 draw calls plus as many again for the shadow
 * pass. The building never moves, so every mesh that shares a material (and
 * the same vertex layout) is baked into world space and merged: ~22 draws.
 *
 * Meshes rejected by `keep` (the UNIT_* / COMM_* hitboxes the viewer reads
 * bounds from) are left untouched. The function is idempotent per scene — the
 * cached useGLTF scene is processed once and flagged in userData.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const FLAG = "auraStaticMerged";

/** Attribute layout signature: names + item sizes + array types + normalized. */
function layoutKey(geo: THREE.BufferGeometry): string {
  const parts = Object.keys(geo.attributes)
    .sort()
    .map((name) => {
      const a = geo.attributes[name] as THREE.BufferAttribute;
      return `${name}:${a.itemSize}:${a.array.constructor.name}:${a.normalized ? 1 : 0}`;
    });
  return `${geo.index ? "i" : "n"}|${parts.join(",")}`;
}

export interface MergeStats {
  before: number;
  after: number;
}

export function mergeStaticMeshes(root: THREE.Object3D, skip: (mesh: THREE.Mesh) => boolean): MergeStats {
  if (root.userData[FLAG]) return root.userData[FLAG] as MergeStats;
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const groups = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
  let before = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || skip(mesh)) return;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    before++;
    const key = `${mesh.material.uuid}|${layoutKey(mesh.geometry)}`;
    let g = groups.get(key);
    if (!g) {
      g = { material: mesh.material, meshes: [] };
      groups.set(key, g);
    }
    g.meshes.push(mesh);
  });

  let after = 0;
  const m = new THREE.Matrix4();
  for (const { material, meshes } of groups.values()) {
    if (meshes.length < 2) {
      after += meshes.length;
      continue;
    }
    const parts = meshes.map((mesh) => {
      m.multiplyMatrices(rootInverse, mesh.matrixWorld);
      return mesh.geometry.clone().applyMatrix4(m);
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) {
      after += meshes.length;
      continue;
    }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const out = new THREE.Mesh(merged, material);
    out.name = `MERGED_${material.name || material.uuid}`;
    out.castShadow = meshes.some((x) => x.castShadow);
    out.receiveShadow = true;
    root.add(out);
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    after++;
  }

  const stats = { before, after };
  root.userData[FLAG] = stats;
  return stats;
}
