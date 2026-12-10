#!/usr/bin/env node
/**
 * Verifies the show-flat GLB against what ShowFlatMode.tsx relies on:
 *   node scripts/verify-showflat-glb.mjs [glb]
 * - the five WALK_* nodes exist once, untransformed, single-material, floor top at y = 0, original zones
 * - the bounding box the viewer centres the flat with is exactly the shell (no stray geometry)
 * - every SHOWFLAT_ROOMS teleport target stands on its own WALK_* zone
 * - file < 5 MB, only extensions three.js supports out of the box
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const path = process.argv[2] ?? `${root}public/sites/auravozdovac/models/aura-showflat.glb`;
const buf = readFileSync(path);
const g = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
const errors = [];
const near = (a, b, t = 0.002) => Math.abs(a - b) <= t;

/** name -> [x0, x1, z0, z1] in glTF space (z = -Blender y), as in the original model */
const WALK = {
  WALK_Living: [-3.3, 3.3, -8, 0],
  WALK_Kitchen: [-1.9, 0, -4.94, -2.4],
  WALK_Bedroom: [0.16, 3.3, -8, -5.06],
  WALK_Bathroom: [-1.64, 0.04, -8, -5.06],
  WALK_Terrace: [-1.42, 1.42, 0.02, 1.3],
};
const BOX = [-3.54, 3.54, -8.24, 1.33];

const bounds = (n) => {
  const p = g.meshes[n.mesh].primitives.map((q) => g.accessors[q.attributes.POSITION]);
  return [0, 1, 2].flatMap((a) => [Math.min(...p.map((q) => q.min[a])), Math.max(...p.map((q) => q.max[a]))]);
};
for (const n of g.nodes) {
  if (n.translation || n.rotation || n.scale || n.matrix) errors.push(`${n.name}: node is transformed`);
}
for (const [name, z] of Object.entries(WALK)) {
  const hit = g.nodes.filter((n) => n.name === name);
  if (hit.length !== 1) {
    errors.push(`${name}: found ${hit.length}x`);
    continue;
  }
  if (g.meshes[hit[0].mesh].primitives.length !== 1) errors.push(`${name}: not a single mesh`);
  const b = bounds(hit[0]);
  if (![b[0], b[1], b[4], b[5]].every((v, i) => near(v, z[i], 0.004))) errors.push(`${name}: zone moved ${b}`);
  if (!near(b[3], 0)) errors.push(`${name}: floor top at ${b[3]}`);
}
const all = g.nodes.filter((n) => n.mesh !== undefined).map(bounds);
const box = [0, 1, 4, 5].map((i) => (i % 2 ? Math.max : Math.min)(...all.map((b) => b[i])));
if (!box.every((v, i) => near(v, BOX[i]))) errors.push(`bounding box ${box} != ${BOX}`);

const src = readFileSync(`${root}src/components/sites/auravozdovac/viewer3d/ShowFlatMode.tsx`, "utf8");
const rooms = [...src.matchAll(/^ {2}(living|kitchen|bedroom|bathroom|terrace): \[([-\d.]+), ([-\d.]+)\]/gm)];
if (rooms.length !== 5) errors.push(`parsed ${rooms.length} teleport targets`);
for (const [, room, x, z] of rooms) {
  const w = WALK[`WALK_${room[0].toUpperCase()}${room.slice(1)}`];
  if (!(+x > w[0] && +x < w[1] && +z > w[2] && +z < w[3])) errors.push(`${room}: teleport target off its floor`);
}
const tris = g.meshes.flatMap((m) => m.primitives).reduce((s, p) => s + g.accessors[p.indices].count / 3, 0);
const prims = g.meshes.reduce((s, m) => s + m.primitives.length, 0);
const ok = new Set(["KHR_draco_mesh_compression", "KHR_materials_emissive_strength", "EXT_texture_webp", "KHR_materials_specular", "KHR_materials_ior"]);
for (const e of g.extensionsUsed ?? []) if (!ok.has(e)) errors.push(`unexpected extension ${e}`);
const mb = buf.length / 1e6;
if (mb >= 5) errors.push(`${mb.toFixed(2)} MB >= 5 MB`);

console.log(`${mb.toFixed(2)} MB | ${tris} triangles | ${g.nodes.length} nodes, ${prims} draw calls | ${g.materials.length} materials | ${g.images?.length ?? 0} textures`);
console.log(`bounding box x ${box[0].toFixed(3)}..${box[1].toFixed(3)}, z ${box[2].toFixed(3)}..${box[3].toFixed(3)}`);
console.log(errors.length ? `FAIL\n- ${errors.join("\n- ")}` : "PASS");
process.exit(errors.length ? 1 : 0);
