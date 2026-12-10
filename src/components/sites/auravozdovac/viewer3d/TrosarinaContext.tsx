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
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Html } from "@react-three/drei";
import { SITE_CONFIG, AURA_FOOTPRINT_RECT } from "@/lib/aura3d/site-config";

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
  const groundGeo = new THREE.CircleGeometry(1000, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x8a8f7a, roughness: 1, metalness: 0 });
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
    const base = new THREE.Color().setHSL(35 / 360, 0.04 + randTint() * 0.12, 0.6 + randTint() * 0.12);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ao = 0.78 + 0.22 * (b.heightM > 0 ? pos.getY(i) / b.heightM : 1);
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
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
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
    const mat = new THREE.MeshStandardMaterial({ color: 0x6b7f4e, roughness: 1, metalness: 0 });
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
  const padMat = new THREE.MeshStandardMaterial({ color: 0x7d7460, roughness: 1, metalness: 0 });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.receiveShadow = true;
  group.add(pad);
  disposables.push(padGeo, padMat);

  // --- trees: one InstancedMesh, seeded placement inside green polygons ---
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.1, 5);
  trunkGeo.translate(0, 0.55, 0); // base y=0, top y=1.1
  const canopyGeo = new THREE.ConeGeometry(1.05, 2.4, 6);
  canopyGeo.translate(0, 2.1, 0); // base y=0.9 (overlaps trunk), apex y=3.3
  paintGeometry(trunkGeo, new THREE.Color(0x5a4030));
  paintGeometry(canopyGeo, new THREE.Color(0x4a7c3f));
  const treeGeo = mergeGeometries([trunkGeo, canopyGeo], false);
  trunkGeo.dispose();
  canopyGeo.dispose();

  if (treeGeo) {
    const randTree = mulberry32(0x7ee5e0);
    const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Decide which world points sit on the Aura parcel (rotated footprint + 2 m).
    const inParcel = (x: number, z: number): boolean => {
      const dx = x - ax;
      const dz = z - az;
      const lx = dx * cosT - dz * sinT;
      const lz = dx * sinT + dz * cosT;
      return lx >= F.xMin - 2 && lx <= F.xMax + 2 && lz >= F.zMin - 2 && lz <= F.zMax + 2;
    };
    const placements: Array<{ x: number; z: number; scale: number; rot: number }> = [];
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
        placements.push({ x, z, scale: 0.8 + randTree() * 0.5, rot: randTree() * Math.PI * 2 });
        placed++;
      }
    }
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    const treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, Math.max(1, placements.length));
    placements.forEach((pl, i) => {
      p.set(pl.x, 0, pl.z);
      q.setFromAxisAngle(up, pl.rot);
      s.set(pl.scale, pl.scale, pl.scale);
      m.compose(p, q, s);
      treeMesh.setMatrixAt(i, m);
      col.setHSL((95 + randTree() * 45) / 360, 0.2 + randTree() * 0.2, 0.86 + randTree() * 0.14);
      treeMesh.setColorAt(i, col);
    });
    treeMesh.instanceMatrix.needsUpdate = true;
    if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
    treeMesh.computeBoundingSphere();
    treeMesh.castShadow = true;
    treeMesh.receiveShadow = true;
    group.add(treeMesh);
    disposables.push(treeGeo, treeMat);
  }

  return {
    group,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      disposables.length = 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TrosarinaContext({
  showFaza2 = true,
  showFaza3 = true,
}: {
  showFaza2?: boolean;
  showFaza3?: boolean;
} ) {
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

  useEffect(() => {
    return () => {
      built?.dispose();
    };
  }, [built]);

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
                    color="#f3f1ea"
                    transparent
                    opacity={0.34}
                    roughness={0.28}
                    metalness={0}
                    depthWrite={false}
                    side={THREE.FrontSide}
                  />
                </mesh>
                <lineSegments geometry={g.edges} position={[0, p.size[1]/ 2, 0]}>
                  <lineBasicMaterial color="#8a8578" transparent opacity={0.35} />
                </lineSegments>
              </group>
              {show && (
                <Html center position={[p.position[0], p.size[1] + 2.5, p.position[1]]}>
                  <div className="whitespace-nowrap rounded-full bg-white/75 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-neutral-700 shadow-sm ring-1 ring-black/5 backdrop-blur-sm">
                    {p.label}
                  </div>
                </Html>
              )}
            </group>
          );
        })}

        {streetLabels.map((l) => (
          <Html key={l.name} center position={[l.pos[0], l.y, l.pos[1]]}>
            <div className="whitespace-nowrap rounded bg-neutral-800/50 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.12em] text-white/80 backdrop-blur-sm">
              {l.name}
            </div>
          </Html>
        ))}
      </group>
    </group>
  );
}