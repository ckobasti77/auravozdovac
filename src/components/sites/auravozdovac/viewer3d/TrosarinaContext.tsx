"use client";

/**
 * TrosarinaContext — the Voždovac neighbourhood around the Aura parcel at
 * Gostivarska 32 (file name kept for history), baked from OpenStreetMap
 * (scripts/fetch-trosarina-osm.mjs) into a static JSON and rendered as merged
 * geometry:
 *
 *  - one merged prism mesh for every OSM building (per-vertex warm tint × base AO),
 *  - merged street ribbons, merged park/forest patches, a ground disc, and the
 *    Aura parcel pad (footprint rect rotated by SITE_CONFIG.buildingRotationDeg),
 *  - one InstancedMesh for all stylised trees (trunk+canopy merged, seeded
 *    placement inside green polygons, per-instance colour variation),
 *  - Faza 2 / Faza 3 milky-glass volumes with "USKORO" badges, toggled by props
 *    without ever unmounting the GPU objects,
 *  - discreet <Html> labels for the main streets present in the bake.
 *
 * All geometry is built in the TRUE frame of the JSON (+X east, −Z north) and
 * mounted inside an inverse transform group — R(−buildingRotationDeg) after a
 * −auraModelAnchor translation — so it lands around the unrotated GLB in the
 * SCENE frame (see site-config.ts).
 *
 * Geometry is built once per dataset in useMemo and disposed on unmount. The
 * fetched JSON is cached at module level so remounts never refetch.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { markShadowsDirty } from "@/lib/aura3d/shadows";
import { isUnderViewerUi, type ViewInsets } from "@/lib/aura3d/screen-safe";
import { SITE_CONFIG, AURA_FOOTPRINT_RECT, AURA_COURTYARD_RECT, trueToScene } from "@/lib/aura3d/site-config";

const RAD = Math.PI / 180;

// ---------------------------------------------------------------------------
// Baked context JSON shape (matches scripts/fetch-trosarina-osm.mjs output)
// ---------------------------------------------------------------------------

type Coord = [number, number];

interface ContextBuilding {
  id: string;
  name?: string;
  footprint: Coord[];
  heightM: number;
}

interface ContextStreet {
  id: string;
  name?: string;
  highway: string;
  widthM: number;
  points: Coord[];
}

interface ContextGreen {
  id: string;
  name?: string;
  kind: "forest" | "park";
  points: Coord[];
}

interface ContextData {
  meta: {
    project: string;
    generated: string;
    source: string;
    endpoint: string;
    center: { lat: number; lng: number };
    radiusM: number;
    frame: string;
    exclusion: { parcelWayIds: string[]; droppedParcel: number; droppedOnFootprint: number };
    counts: { buildings: number; streets: number; greens: number };
    fallback: boolean;
  };
  buildings: ContextBuilding[];
  streets: ContextStreet[];
  greens: ContextGreen[];
}

/** Named-street label patterns (Cyrillic + Latin), same list as the bake script. */
const STREET_NAME_PATTERNS: Array<[string, RegExp]> = [
  ["Gostivarska", /гостиварск|gostivarsk/i],
  ["Vojvode Stepe", /степе|stepe/i],
  ["Vitanovačka", /витановачк|vitanova[čc]k/i],
  ["Kralja Vladimira", /краља владимира|kralja vladimira/i],
  ["Bulevar oslobođenja", /булевар ослобођења|bulevar oslobo[đd]/i],
];

// ---------------------------------------------------------------------------
// Module-level fetch cache (remounts reuse the in-flight/settled promise)
// ---------------------------------------------------------------------------

let contextDataCache: Promise<ContextData> | null = null;

function loadContextData(): Promise<ContextData> {
  if (!contextDataCache) {
    contextDataCache = fetch("/sites/auravozdovac/models/trosarina-context.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<ContextData>;
      })
      .catch((e) => {
        contextDataCache = null; // allow a retry on a later remount
        throw e;
      });
  }
  return contextDataCache;
}

// ---------------------------------------------------------------------------
// Small deterministic helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(x: number, z: number, poly: Coord[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function polygonArea(poly: Coord[]): number {
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  return Math.abs(area) / 2;
}

/** Fill a geometry's colour attribute with one flat colour (for merging trees). */
function paintGeometry(geo: THREE.BufferGeometry, color: THREE.Color): void {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/**
 * Procedural facade rhythm for the OSM massing: storey bands every 3 m and a
 * window grid along each wall, computed in the fragment shader from the world
 * position (no textures, no extra draw calls). Anti-aliased with fwidth and
 * faded out with distance, so the context gains real-world scale from the
 * terrace and the street presets without turning into moiré from above.
 */
function addFacadeRhythm(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCtxPos;\nvarying vec3 vCtxN;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvCtxPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCtxN = normalize(mat3(modelMatrix) * objectNormal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vCtxPos;
varying vec3 vCtxN;
float ctxBand(float x, float a, float b) {
  float w = fwidth(x);
  return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x);
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
{
  vec3 cn = normalize(vCtxN);
  float wall = 1.0 - smoothstep(0.35, 0.6, abs(cn.y));
  vec3 ct = normalize(vec3(-cn.z, 0.0, cn.x) + 1e-5);
  float fu = fract(dot(vCtxPos, ct) / 2.7);
  float fv = fract(vCtxPos.y / 3.0);
  float fade = 1.0 - smoothstep(170.0, 360.0, distance(vCtxPos, cameraPosition));
  float win = ctxBand(fu, 0.2, 0.8) * ctxBand(fv, 0.3, 0.8) * step(0.9, vCtxPos.y) * wall * fade;
  float slab = (1.0 - ctxBand(fv, 0.03, 0.97)) * wall * fade;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.4, 0.45), win * 0.85);
  diffuseColor.rgb *= 1.0 - 0.12 * slab;
  roughnessFactor = mix(roughnessFactor, 0.22, win);
}`,
      );
  };
  mat.customProgramCacheKey = () => "aura-ctx-facade-v1";
}

/** Street classes that get kerb-side tree rows. */
const STREET_TREE_HIGHWAYS = new Set(["residential", "tertiary", "secondary"]);
/** Spacing of street trees along the kerb (m). */
const STREET_TREE_SPACING = 14;
/** Street trees only inside this radius (m) — beyond it the haze takes over. */
const STREET_TREE_RADIUS = 340;
const GRID = 24;
/** Trees closer than this to the parcel cast shadows (≈ the sun's shadow-camera extent). */
const TREE_SHADOW_RADIUS = 140;

/**
 * Point test against every OSM building footprint and street ribbon, through a
 * uniform grid so thousands of candidate tree positions stay cheap.
 */
function buildObstacleIndex(data: ContextData): (x: number, z: number) => boolean {
  const cells = new Map<string, { polys: Coord[][]; segs: Array<[number, number, number, number, number]> }>();
  const cell = (cx: number, cz: number) => {
    const k = `${cx},${cz}`;
    let c = cells.get(k);
    if (!c) {
      c = { polys: [], segs: [] };
      cells.set(k, c);
    }
    return c;
  };
  const cover = (x0: number, z0: number, x1: number, z1: number, fn: (c: ReturnType<typeof cell>) => void) => {
    for (let cx = Math.floor(x0 / GRID); cx <= Math.floor(x1 / GRID); cx++) {
      for (let cz = Math.floor(z0 / GRID); cz <= Math.floor(z1 / GRID); cz++) fn(cell(cx, cz));
    }
  };
  for (const b of data.buildings) {
    if (b.footprint.length < 3) continue;
    const xs = b.footprint.map((c) => c[0]);
    const zs = b.footprint.map((c) => c[1]);
    cover(Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5, (c) => c.polys.push(b.footprint));
  }
  for (const s of data.streets) {
    for (let i = 0; i < s.points.length - 1; i++) {
      const [x0, z0] = s.points[i];
      const [x1, z1] = s.points[i + 1];
      const r = s.widthM / 2 + 1.2;
      cover(Math.min(x0, x1) - r, Math.min(z0, z1) - r, Math.max(x0, x1) + r, Math.max(z0, z1) + r, (c) =>
        c.segs.push([x0, z0, x1, z1, r]),
      );
    }
  }
  return (x, z) => {
    const c = cells.get(`${Math.floor(x / GRID)},${Math.floor(z / GRID)}`);
    if (!c) return false;
    for (const poly of c.polys) if (pointInPolygon(x, z, poly)) return true;
    for (const [x0, z0, x1, z1, r] of c.segs) {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2));
      const ex = x0 + t * dx - x;
      const ez = z0 + t * dz - z;
      if (ex * ex + ez * ez < r * r) return true;
    }
    return false;
  };
}

/**
 * A soft deciduous street tree (~130 triangles): tapered trunk + three merged
 * low-poly canopy lobes with smooth normals, coloured per vertex (bark /
 * foliage); the per-instance colour then varies the foliage hue.
 */
function buildTreeGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.13, 0.2, 2.6, 6, 1, true);
  trunk.translate(0, 1.3, 0);
  paintGeometry(trunk, new THREE.Color(0x4a3a2c));
  const lobes: THREE.BufferGeometry[] = [
    [0, 4.3, 0, 2.3],
    [0.95, 3.7, 0.35, 1.6],
    [-0.8, 3.85, -0.45, 1.7],
  ].map(([x, y, z, r]) => {
    const g = mergeVertices(new THREE.IcosahedronGeometry(r, r > 2 ? 1 : 0).deleteAttribute("uv").deleteAttribute("normal"));
    g.scale(1, 0.86, 1);
    g.computeVertexNormals();
    g.translate(x, y, z);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    paintGeometry(nonIdx, new THREE.Color(0x5f8a45));
    return nonIdx;
  });
  trunk.deleteAttribute("uv");
  const trunkNonIdx = trunk.toNonIndexed();
  trunk.dispose();
  const merged = mergeGeometries([trunkNonIdx, ...lobes], false) ?? trunkNonIdx;
  if (merged !== trunkNonIdx) trunkNonIdx.dispose();
  lobes.forEach((g) => g.dispose());
  return merged;
}

// ---------------------------------------------------------------------------
// Scene assembly
// ---------------------------------------------------------------------------

interface BuiltContext {
  group: THREE.Group;
  dispose: () => void;
}

function buildContextScene(data: ContextData): BuiltContext {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const theta = SITE_CONFIG.buildingRotationDeg * RAD;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const { x: ax, z: az } = SITE_CONFIG.auraModelAnchor;
  const F = AURA_FOOTPRINT_RECT;

  // --- ground disc ---
  // 1.2 km disc: well past the fog's far plane, so it dissolves into the horizon.
  const groundGeo = new THREE.CircleGeometry(1200, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x9a9a84, roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);
  disposables.push(groundGeo, groundMat);

  // --- buildings: one merged prism mesh, per-vertex tint × base AO ---
  const randTint = mulberry32(0xa11ae);
  const buildingParts: THREE.BufferGeometry[] = [];
  for (const b of data.buildings) {
    if (b.footprint.length < 3) continue;
    const shape = new THREE.Shape();
    b.footprint.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: b.heightM, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); // (x, −z, h) → (x, h, z): footprint flat, height up
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    // Warm "architectural clay" massing — muted so the Aura facade stays the hero.
    const base = new THREE.Color().setHSL((30 + randTint() * 10) / 360, 0.08 + randTint() * 0.08, 0.4 + randTint() * 0.08);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ao = 0.72 + 0.28 * Math.sqrt(b.heightM > 0 ? THREE.MathUtils.clamp(pos.getY(i) / b.heightM, 0, 1) : 1);
      c.copy(base).multiplyScalar(ao);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    buildingParts.push(geo);
  }
  const buildingGeo = mergeGeometries(buildingParts, false);
  buildingParts.forEach((g) => g.dispose());
  if (buildingGeo) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    addFacadeRhythm(mat);
    const mesh = new THREE.Mesh(buildingGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(buildingGeo, mat);
  }

  // --- streets: merged flat ribbons (explicit up-normals, DoubleSide) ---
  const streetParts: THREE.BufferGeometry[] = [];
  for (const s of data.streets) {
    if (s.points.length < 2) continue;
    const half = s.widthM / 2;
    const L: Coord[] = [];
    const R: Coord[] = [];
    for (let i = 0; i < s.points.length; i++) {
      const [x, z] = s.points[i];
      let tx: number;
      let tz: number;
      if (i === 0) {
        tx = s.points[1][0] - x;
        tz = s.points[1][1] - z;
      } else if (i === s.points.length - 1) {
        tx = x - s.points[i - 1][0];
        tz = z - s.points[i - 1][1];
      } else {
        tx = s.points[i + 1][0] - s.points[i - 1][0];
        tz = s.points[i + 1][1] - s.points[i - 1][1];
      }
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const rx = -tz; // right normal of the tangent
      const rz = tx;
      L.push([x + half * rx, z + half * rz]);
      R.push([x - half * rx, z - half * rz]);
    }
    const y = 0.06;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    for (let i = 0; i < s.points.length - 1; i++) {
      const [lx0, lz0] = L[i];
      const [lx1, lz1] = L[i + 1];
      const [rx0, rz0] = R[i];
      const [rx1, rz1] = R[i + 1];
      positions.push(lx0, y, lz0, lx1, y, lz1, rx1, y, rz1);
      positions.push(lx0, y, lz0, rx1, y, rz1, rx0, y, rz0);
      for (let k = 0; k < 6; k++) {
        normals.push(0, 1, 0);
        uvs.push(0, 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    streetParts.push(geo);
  }
  const streetGeo = mergeGeometries(streetParts, false);
  streetParts.forEach((g) => g.dispose());
  if (streetGeo) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a4c50, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(streetGeo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(streetGeo, mat);
  }

  // --- greens: merged flat patches (parks / forests) ---
  const greenParts: THREE.BufferGeometry[] = [];
  for (const g of data.greens) {
    if (g.points.length < 3) continue;
    const shape = new THREE.Shape();
    g.points.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.02, 0);
    greenParts.push(geo);
  }
  const greenGeo = mergeGeometries(greenParts, false);
  greenParts.forEach((g) => g.dispose());
  if (greenGeo) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x768a55, roughness: 1, metalness: 0 });
    const mesh = new THREE.Mesh(greenGeo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(greenGeo, mat);
  }

  // --- Aura parcel pad: footprint rect rotated by buildingRotationDeg around the anchor ---
  const padCorners: Coord[] = (
    [
      [F.xMin, F.zMin],
      [F.xMax, F.zMin],
      [F.xMax, F.zMax],
      [F.xMin, F.zMax],
    ] as Coord[]
  )
    .map(([lx, lz]) => [ax + lx * cosT + lz * sinT, az - lx * sinT + lz * cosT])
    .map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  const padShape = new THREE.Shape();
  padCorners.forEach(([x, z], i) => (i === 0 ? padShape.moveTo(x, -z) : padShape.lineTo(x, -z)));
  padShape.closePath();
  const padGeo = new THREE.ShapeGeometry(padShape);
  padGeo.rotateX(-Math.PI / 2);
  padGeo.translate(0, 0.04, 0);
  const padMat = new THREE.MeshStandardMaterial({ color: 0xa59e8e, roughness: 1, metalness: 0 });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.receiveShadow = true;
  group.add(pad);
  disposables.push(padGeo, padMat);

  // --- trees: one InstancedMesh (parks, forests and street rows) ---
  // The Aura courtyard trees (incl. the pink blossom trees) live in the GLB
  // itself, so nothing is planted on the parcel or in its courtyard here.
  const treeGeo = buildTreeGeometry();
  const randTree = mulberry32(0x7ee5e0);
  // GLB-local test: footprint + rear courtyard, 3 m margin.
  const inParcel = (x: number, z: number): boolean => {
    const dx = x - ax;
    const dz = z - az;
    const lx = dx * cosT - dz * sinT;
    const lz = dx * sinT + dz * cosT;
    return (
      lx >= Math.min(F.xMin, AURA_COURTYARD_RECT.xMin) - 3 &&
      lx <= Math.max(F.xMax, AURA_COURTYARD_RECT.xMax) + 3 &&
      lz >= Math.min(F.zMin, AURA_COURTYARD_RECT.zMin) - 3 &&
      lz <= Math.max(F.zMax, AURA_COURTYARD_RECT.zMax) + 3
    );
  };
  const placements: Array<{ x: number; z: number; scale: number; rot: number }> = [];

  // Parks and forests: seeded scatter inside the polygons.
  for (const g of data.greens) {
    const isForest = g.kind === "forest";
    const target = Math.min(isForest ? 700 : 150, Math.round(polygonArea(g.points) * (isForest ? 1 / 45 : 1 / 80)));
    if (target <= 0) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of g.points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    let placed = 0;
    let attempts = 0;
    const maxAttempts = target * 30 + 200;
    while (placed < target && attempts < maxAttempts) {
      attempts++;
      const x = minX + randTree() * (maxX - minX);
      const z = minZ + randTree() * (maxZ - minZ);
      if (!pointInPolygon(x, z, g.points)) continue;
      if (inParcel(x, z)) continue;
      placements.push({ x, z, scale: 0.85 + randTree() * 0.55, rot: randTree() * Math.PI * 2 });
      placed++;
    }
  }

  // Street rows: both kerbs of residential / tertiary / secondary streets,
  // every ~13 m, skipping anything that would stand in a building or a road.
  const blocked = buildObstacleIndex(data);
  for (const st of data.streets) {
    if (!STREET_TREE_HIGHWAYS.has(st.highway) || st.points.length < 2) continue;
    const off = st.widthM / 2 + 2.4;
    for (let i = 0; i < st.points.length - 1; i++) {
      const [x0, z0] = st.points[i];
      const [x1, z1] = st.points[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 4) continue;
      const tx = (x1 - x0) / len;
      const tz = (z1 - z0) / len;
      const steps = Math.floor(len / STREET_TREE_SPACING);
      for (let k = 0; k <= steps; k++) {
        const along = (k + 0.5) * (len / (steps + 1));
        for (const side of [-1, 1]) {
          const jitter = (randTree() - 0.5) * 2.5;
          const x = x0 + tx * (along + jitter) - tz * off * side;
          const z = z0 + tz * (along + jitter) + tx * off * side;
          if (x * x + z * z > STREET_TREE_RADIUS * STREET_TREE_RADIUS) continue;
          if (inParcel(x, z) || blocked(x, z)) continue;
          placements.push({ x, z, scale: 0.75 + randTree() * 0.35, rot: randTree() * Math.PI * 2 });
        }
      }
    }
  }

  // Two instanced batches: trees near the parcel cast shadows, the rest (deep
  // in the haze) do not — the shadow pass only re-draws what can be seen.
  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  const near = placements.filter((pl) => Math.hypot(pl.x - ax, pl.z - az) < TREE_SHADOW_RADIUS);
  const far = placements.filter((pl) => Math.hypot(pl.x - ax, pl.z - az) >= TREE_SHADOW_RADIUS);
  for (const [batch, shadows] of [
    [near, true],
    [far, false],
  ] as const) {
    if (batch.length === 0) continue;
    const treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, batch.length);
    batch.forEach((pl, i) => {
      p.set(pl.x, 0, pl.z);
      q.setFromAxisAngle(up, pl.rot);
      sc.set(pl.scale, pl.scale * (0.9 + randTree() * 0.25), pl.scale);
      m.compose(p, q, sc);
      treeMesh.setMatrixAt(i, m);
      col.setHSL((78 + randTree() * 34) / 360, 0.28 + randTree() * 0.2, 0.82 + randTree() * 0.18);
      treeMesh.setColorAt(i, col);
    });
    treeMesh.instanceMatrix.needsUpdate = true;
    if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
    treeMesh.computeBoundingSphere();
    treeMesh.castShadow = shadows;
    treeMesh.receiveShadow = true;
    group.add(treeMesh);
  }
  disposables.push(treeGeo, treeMat);

  return {
    group,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      disposables.length = 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Street label — hidden while the Aura building stands between it and the camera
// ---------------------------------------------------------------------------

/** Aura massing in the SCENE frame (main block + wing + parapet), for label occlusion. */
const AURA_OCCLUDER = new THREE.Box3(
  new THREE.Vector3(AURA_FOOTPRINT_RECT.xMin, 0, AURA_FOOTPRINT_RECT.zMin),
  new THREE.Vector3(AURA_FOOTPRINT_RECT.xMax, 27, AURA_FOOTPRINT_RECT.zMax),
);
/** Labels further than this from the camera fade out (they would only clutter). */
const LABEL_MAX_DISTANCE = 420;

function StreetLabel({ name, pos, y, insets }: { name: string; pos: Coord; y: number; insets: ViewInsets }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(true);
  const scenePos = useMemo(() => {
    const [sx, sz] = trueToScene(pos[0], pos[1]);
    return new THREE.Vector3(sx, y, sz);
  }, [pos, y]);
  const ray = useMemo(() => new THREE.Ray(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const ndc = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    const el = ref.current;
    if (!el) return;
    const dist = camera.position.distanceTo(scenePos);
    ray.origin.copy(camera.position);
    ray.direction.copy(scenePos).sub(camera.position).normalize();
    const blocked = ray.intersectBox(AURA_OCCLUDER, hit) !== null && camera.position.distanceTo(hit) < dist;
    ndc.copy(scenePos).project(camera);
    const sx = ((ndc.x + 1) / 2) * size.width;
    const sy = ((1 - ndc.y) / 2) * size.height;
    const underUi =
      ndc.z > 1 ||
      isUnderViewerUi(sx - 50, sy, size.width, size.height, insets) ||
      isUnderViewerUi(sx + 50, sy, size.width, size.height, insets);
    const visible = !blocked && !underUi && dist < LABEL_MAX_DISTANCE;
    if (visible !== shown.current) {
      shown.current = visible;
      el.style.opacity = visible ? "1" : "0";
    }
  });

  return (
    <Html center position={[pos[0], y, pos[1]]} zIndexRange={[10, 0]}>
      <div
        ref={ref}
        className="pointer-events-none whitespace-nowrap rounded bg-[#072d2c]/60 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.14em] text-[#faf6f0]/85 backdrop-blur-sm transition-opacity duration-300"
      >
        {name}
      </div>
    </Html>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TrosarinaContext({
  showFaza2 = true,
  showFaza3 = true,
  phaseLabels,
  viewInsets = { left: 0, right: 0 },
}: {
  showFaza2?: boolean;
  showFaza3?: boolean;
  /** Desktop panels covering the canvas edges — labels fade out under them. */
  viewInsets?: ViewInsets;
  /** Localised badge text per phase (falls back to SITE_CONFIG labels). */
  phaseLabels?: Partial<Record<"faza2" | "faza3", string>>;
}) {
  const [data, setData] = useState<ContextData | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadContextData()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        /* static bake missing — render nothing rather than crash the viewer */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const built = useMemo(() => (data ? buildContextScene(data) : null), [data]);

  const gl = useThree((st) => st.gl);
  useEffect(() => {
    if (built) markShadowsDirty(gl);
    return () => {
      built?.dispose();
    };
  }, [built, gl]);

  // Phase volumes: built once, toggled via `visible` (never unmounted).
  const phaseGeoms = useMemo(
    () =>
      SITE_CONFIG.futurePhases.map((p) => {
        const box = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]);
        return { box, edges: new THREE.EdgesGeometry(box) };
      }),
    [],
  );
  useEffect(() => {
    return () => {
      phaseGeoms.forEach((g) => {
        g.box.dispose();
        g.edges.dispose();
      });
    };
  }, [phaseGeoms]);

  // Street labels: one per named main street, at its point nearest the origin.
  const streetLabels = useMemo(() => {
    if (!data) return [];
    const labels: Array<{ name: string; pos: Coord; y: number }> = [];
    for (const [name, re] of STREET_NAME_PATTERNS) {
      let best: { d2: number; x: number; z: number } | null = null;
      for (const s of data.streets) {
        if (!s.name || !re.test(s.name)) continue;
        for (const [x, z] of s.points) {
          const d2 = x * x + z * z;
          if (!best || d2 < best.d2) best = { d2, x, z };
        }
      }
      if (best) labels.push({ name, pos: [best.x, best.z], y: 1.6 });
    }
    return labels;
  }, [data]);

  if (!data || !built) return null;

  return (
    <group rotation={[0, -SITE_CONFIG.buildingRotationDeg * RAD, 0]}>
      <group position={[-SITE_CONFIG.auraModelAnchor.x, 0, -SITE_CONFIG.auraModelAnchor.z]}>
        <primitive object={built.group} />

        {SITE_CONFIG.futurePhases.map((p, i) => {
          const show = p.id === "faza2" ? showFaza2 : showFaza3;
          const g = phaseGeoms[i];
          const rotY = ((p.rotationDeg ?? 0) + SITE_CONFIG.buildingRotationDeg) * RAD;
          return (
            <group key={p.id}>
              <group visible={show} position={[p.position[0], 0, p.position[1]]} rotation={[0, rotY, 0]}>
                <mesh geometry={g.box} position={[0, p.size[1] / 2, 0]}>
                  <meshStandardMaterial
                    color="#f6efe4"
                    transparent
                    opacity={0.52}
                    roughness={0.28}
                    metalness={0}
                    depthWrite={false}
                    side={THREE.FrontSide}
                  />
                </mesh>
                <lineSegments geometry={g.edges} position={[0, p.size[1]/ 2, 0]}>
                  <lineBasicMaterial color="#C8956C" transparent opacity={0.85} />
                </lineSegments>
              </group>
              {show && (
                <Html center position={[p.position[0], p.size[1] + 2.5, p.position[1]]}>
                  <div className="whitespace-nowrap rounded-full bg-white/75 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-neutral-700 shadow-sm ring-1 ring-black/5 backdrop-blur-sm">
                    {phaseLabels?.[p.id] ?? p.label}
                  </div>
                </Html>
              )}
            </group>
          );
        })}

        {streetLabels.map((l) => (
          <StreetLabel key={l.name} name={l.name} pos={l.pos} y={l.y} insets={viewInsets} />
        ))}
      </group>
    </group>
  );
}