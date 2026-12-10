#!/usr/bin/env node
/**
 * Verifies the web GLB against src/data/aura-units.json:
 *   node scripts/verify-aura-glb.mjs [glb] [baseline-glb]
 * - every unit's meshName exists exactly once, is a mesh and sits under its FLOOR_XX node
 * - hitbox bounds match the baseline export (2 mm tolerance) and unitId extras match the catalogue
 * - no stray hitboxes, textures <= 1024 px, file < 8 MB
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const glbPath = process.argv[2] ?? `${root}public/sites/auravozdovac/models/aura-vozdovac.glb`;
const basePath = process.argv[3] ?? `${root}assets/blender/aura-vozdovac-raw.glb`;
const MAX_MB = 8;
const MAX_PX = 1024;
const TOL = 0.002;

function load(path) {
  const buf = readFileSync(path);
  if (buf.toString("ascii", 0, 4) !== "glTF") throw new Error(`${path} is not a GLB`);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString("utf8", 20, 20 + len));
  const bin = buf.subarray(20 + len + 8);
  const parent = new Map();
  json.nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));
  return { json, bin, parent, bytes: buf.length };
}

/** World bounds; hitboxes and floor nodes only ever carry translations. */
function bounds({ json, parent }, i) {
  const pos = json.meshes[json.nodes[i].mesh].primitives.map((p) => json.accessors[p.attributes.POSITION]);
  const t = [0, 0, 0];
  for (let k = i; k !== undefined; k = parent.get(k)) {
    const n = json.nodes[k];
    if (n.rotation || n.scale || n.matrix) throw new Error(`${n.name} has a rotation/scale/matrix`);
    n.translation?.forEach((v, a) => (t[a] += v));
  }
  return [0, 1, 2].flatMap((a) => [Math.min(...pos.map((p) => p.min[a])) + t[a], Math.max(...pos.map((p) => p.max[a])) + t[a]]);
}

function webpSize(b) {
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") {
    const v = b.readUInt32LE(21);
    return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

const glb = load(glbPath);
const base = load(basePath);
const { units } = JSON.parse(readFileSync(`${root}src/data/aura-units.json`, "utf8"));
const errors = [];
const indexOf = (g, name) => g.json.nodes.flatMap((n, i) => (n.name === name ? [i] : []));

let worst = 0;
for (const u of units) {
  const hit = indexOf(glb, u.meshName);
  if (hit.length !== 1) {
    errors.push(`${u.meshName}: found ${hit.length}x`);
    continue;
  }
  const node = glb.json.nodes[hit[0]];
  if (node.mesh === undefined) errors.push(`${u.meshName}: not a mesh`);
  const floor = `FLOOR_${String(u.floor).padStart(2, "0")}`;
  const p = glb.json.nodes[glb.parent.get(hit[0])]?.name;
  if (p !== floor) errors.push(`${u.meshName}: parent ${p}, expected ${floor}`);
  if (node.extras?.unitId !== u.id) errors.push(`${u.meshName}: unitId ${node.extras?.unitId}, expected ${u.id}`);
  const a = bounds(glb, hit[0]);
  const b = bounds(base, indexOf(base, u.meshName)[0]);
  const d = Math.max(...a.map((v, k) => Math.abs(v - b[k])));
  worst = Math.max(worst, d);
  if (d > TOL) errors.push(`${u.meshName}: bounds moved by ${(d * 1000).toFixed(1)} mm`);
}
const names = new Set(units.map((u) => u.meshName));
for (const n of glb.json.nodes) if (/^(UNIT_|COMM_)/.test(n.name) && !names.has(n.name)) errors.push(`stray hitbox ${n.name}`);
for (let f = 0; f < 8; f++) if (indexOf(glb, `FLOOR_0${f}`).length !== 1) errors.push(`FLOOR_0${f} missing`);

const images = (glb.json.images ?? []).map((im) => {
  const v = glb.json.bufferViews[im.bufferView];
  const data = glb.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const [w, h] = webpSize(data);
  if (Math.max(w, h) > MAX_PX) errors.push(`${im.name}: ${w}x${h}`);
  return `${im.name} ${w}x${h} ${(v.byteLength / 1024).toFixed(0)} KB`;
});
const mb = glb.bytes / 1e6;
if (mb >= MAX_MB) errors.push(`file is ${mb.toFixed(2)} MB`);
const tris = glb.json.nodes.reduce(
  (s, n) => s + (n.mesh === undefined ? 0 : glb.json.meshes[n.mesh].primitives.reduce((q, p) => q + glb.json.accessors[p.indices].count / 3, 0)), 0);

console.log(`GLB        ${mb.toFixed(2)} MB, ${glb.json.nodes.length} nodes, ${glb.json.meshes.length} meshes, ${Math.round(tris)} triangles drawn`);
console.log(`Textures   ${images.join(" | ")}`);
console.log(`Materials  ${glb.json.materials.map((m) => m.name + (m.alphaMode ? `[${m.alphaMode}]` : "")).join(", ")}`);
console.log(`Extensions ${glb.json.extensionsUsed?.join(", ")}`);
console.log(`Hitboxes   ${units.length - errors.filter((e) => /^(UNIT|COMM)/.test(e)).length}/${units.length} ok, largest shift ${(worst * 1000).toFixed(3)} mm`);
if (errors.length) {
  console.error(`\nFAILED\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log("PASS");
