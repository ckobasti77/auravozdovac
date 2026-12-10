#!/usr/bin/env node
/**
 * fetch-trosarina-osm.mjs — bakes the Voždovac street context around the Aura
 * parcel at Gostivarska 32 (Beograd) into a static JSON for the viewer.
 * (File/JSON names keep the historic "trosarina" prefix.)
 *
 * Data chain (first success wins):
 *   1. Overpass API mirrors (overpass-api.de → kumi → private.coffee → osm.ch → osm.jp)
 *   2. OSM API 0.6 /map bbox (raw XML, mini parser) — works when Overpass is down/banned
 *   3. Deterministic block layout approximating the Gostivarska block (meta.fallback=true)
 *
 * - lat/lng → local metres (x = east, z = south; north = −Z), origin = parcel point.
 * - Buildings are dropped ONLY when (a) their OSM id is in parcelOsmWayIds (the
 *   houses on the assembled parcel), or (b) their exact polygon comes within
 *   footprintMarginM of the Aura footprint (main block + wing) or its rear
 *   courtyard — precise polygon/polygon test, no radius, no bounding box, so
 *   neighbours across the street are never touched.
 * - After the bake a collision report checks Aura, courtyard, Faza 2 and Faza 3
 *   against every kept building and street ribbon; any overlap sets exitCode 1.
 * - Heights: height tag → building:levels × 3.1 m → 12 m fallback.
 *
 * Config: src/lib/aura3d/site-config.ts (single source of truth; parsed, not copied).
 * Output: public/sites/auravozdovac/models/trosarina-context.json
 *
 * Usage: node scripts/fetch-trosarina-osm.mjs
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = resolve(ROOT, "src/lib/aura3d/site-config.ts");
const OUT_PATH = resolve(ROOT, "public/sites/auravozdovac/models/trosarina-context.json");

const UA = "aura-vozdovac-context-bake/1.0 (static one-off bake for the Aura Vozdovac viewer)";
const M_PER_DEG = 111320;
const RAD = Math.PI / 180;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass.osm.jp/api/interpreter",
];
const MIRROR_TIMEOUT_MS = 20_000;

const HIGHWAY_KEEP = new Set([
  "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified",
  "residential", "service", "living_street", "pedestrian", "road",
]);
const HIGHWAY_WIDTH_M = {
  motorway: 26, trunk: 24, primary: 20, secondary: 15, tertiary: 12,
  unclassified: 10, residential: 9, service: 6, living_street: 7,
  pedestrian: 9, road: 9,
};

/** Aura massing in the GLB-local frame (docs/3d/aura-building-spec.json → massing). */
const AURA_PARTS_LOCAL = {
  mainBlock: { xMin: 0, xMax: 34.2, zMin: -13.5, zMax: 0 },
  wing: { xMin: -9, xMax: 0, zMin: -13.5, zMax: 6 },
  courtyard: { xMin: 0, xMax: 34.2, zMin: -21.5, zMax: -13.5 },
};

// ---------------------------------------------------------------------------
// Config — parsed from site-config.ts so the app and the bake share one source.
// ---------------------------------------------------------------------------
const CONFIG_DEFAULTS = {
  lat: 44.7782, lng: 20.474879, radiusM: 500, marginM: 1, anchorX: 17.3, anchorZ: 4.2, rotationDeg: 114,
  parcelWayIds: ["400904463", "400904464", "400904465"],
  phases: [],
};

async function loadSiteConfig() {
  const cfg = { ...CONFIG_DEFAULTS };
  let raw = null;
  try {
    raw = await readFile(CONFIG_PATH, "utf8");
  } catch {
    console.warn(`  ! ${CONFIG_PATH} not readable — using built-in defaults`);
    return cfg;
  }
  // Only the SITE_CONFIG literal (the interface above it mentions the same keys).
  const lit = raw.slice(Math.max(0, raw.indexOf("export const SITE_CONFIG")));
  const num = (re, fallback) => {
    const m = lit.match(re);
    return m ? parseFloat(m[1]) : fallback;
  };
  const block = (key) => {
    const m = lit.match(new RegExp(`${key}:\\s*\\{([^}]*)\\}`));
    return m ? m[1] : "";
  };
  const pc = block("parcelCenter");
  cfg.lat = /lat:\s*([-\d.]+)/.test(pc) ? parseFloat(pc.match(/lat:\s*([-\d.]+)/)[1]) : cfg.lat;
  cfg.lng = /lng:\s*([-\d.]+)/.test(pc) ? parseFloat(pc.match(/lng:\s*([-\d.]+)/)[1]) : cfg.lng;
  cfg.radiusM = num(/contextRadiusM:\s*([\d.]+)/, cfg.radiusM);
  cfg.marginM = num(/footprintMarginM:\s*([\d.]+)/, cfg.marginM);
  cfg.rotationDeg = num(/buildingRotationDeg:\s*(-?[\d.]+)/, cfg.rotationDeg);
  const anchor = block("auraModelAnchor");
  cfg.anchorX = /x:\s*(-?[\d.]+)/.test(anchor) ? parseFloat(anchor.match(/x:\s*(-?[\d.]+)/)[1]) : cfg.anchorX;
  cfg.anchorZ = /z:\s*(-?[\d.]+)/.test(anchor) ? parseFloat(anchor.match(/z:\s*(-?[\d.]+)/)[1]) : cfg.anchorZ;
  const ids = lit.match(/parcelOsmWayIds:\s*\[([^\]]*)\]/);
  if (ids) cfg.parcelWayIds = [...ids[1].matchAll(/"(\d+)"/g)].map((m) => m[1]);
  cfg.phases = [...lit.matchAll(/\{\s*id:\s*"(faza\d)"[^}]*?position:\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\][^}]*?size:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\]([^}]*)\}/g)].map((m) => {
    const rot = m[7].match(/rotationDeg:\s*(-?[\d.]+)/);
    return {
      id: m[1],
      x: parseFloat(m[2]), z: parseFloat(m[3]),
      w: parseFloat(m[4]), h: parseFloat(m[5]), d: parseFloat(m[6]),
      rotationDeg: rot ? parseFloat(rot[1]) : 0,
    };
  });

  if (!(cfg.lat > 44 && cfg.lat < 45.5 && cfg.lng > 19.5 && cfg.lng < 21.5)) {
    console.warn("  ! parsed lat/lng outside the Belgrade area — using built-in defaults");
    return { ...CONFIG_DEFAULTS };
  }
  return cfg;
}

// ---------------------------------------------------------------------------
// Planar geometry (context frame, metres)
// ---------------------------------------------------------------------------
/** Local rect → world ring: anchor + R(θ)·p (same formula as site-config.ts sceneToTrue). */
function rectRing(r, thetaDeg, ax, az) {
  const t = thetaDeg * RAD;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  return [[r.xMin, r.zMin], [r.xMax, r.zMin], [r.xMax, r.zMax], [r.xMin, r.zMax]].map(([lx, lz]) => [
    ax + lx * cos + lz * sin,
    az - lx * sin + lz * cos,
  ]);
}

function auraRings(cfg) {
  const out = {};
  for (const [k, r] of Object.entries(AURA_PARTS_LOCAL)) out[k] = rectRing(r, cfg.rotationDeg, cfg.anchorX, cfg.anchorZ);
  return out;
}

function phaseRing(cfg, p) {
  return rectRing({ xMin: -p.w / 2, xMax: p.w / 2, zMin: -p.d / 2, zMax: p.d / 2 }, cfg.rotationDeg + p.rotationDeg, p.x, p.z);
}

/** Open ring (drop the closing duplicate vertex). */
const openRing = (pts) => (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1] ? pts.slice(0, -1) : pts);

function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function pointSegDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1e-9;
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

function segSegDist(a, b, c, d) {
  const orient = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (orient(a, b, c) !== orient(a, b, d) && orient(c, d, a) !== orient(c, d, b)) return 0;
  return Math.min(pointSegDist(a, c, d), pointSegDist(b, c, d), pointSegDist(c, a, b), pointSegDist(d, a, b));
}

/** Gap between two closed polygons (open rings); −1 when one contains a vertex of the other. */
function polygonGap(A, B) {
  if (A.some(([x, z]) => pointInPolygon(x, z, B)) || B.some(([x, z]) => pointInPolygon(x, z, A))) return -1;
  let d = Infinity;
  for (let i = 0; i < A.length; i++) {
    for (let k = 0; k < B.length; k++) {
      d = Math.min(d, segSegDist(A[i], A[(i + 1) % A.length], B[k], B[(k + 1) % B.length]));
      if (d === 0) return 0;
    }
  }
  return d;
}

/** Gap between a polygon and a street ribbon (centre-line polyline buffered by halfWidth). */
function polygonRibbonGap(R, line, halfWidth) {
  if (line.some(([x, z]) => pointInPolygon(x, z, R))) return -halfWidth;
  let d = Infinity;
  for (let i = 0; i < R.length; i++) {
    for (let k = 0; k < line.length - 1; k++) d = Math.min(d, segSegDist(R[i], R[(i + 1) % R.length], line[k], line[k + 1]));
  }
  return d - halfWidth;
}

// ---------------------------------------------------------------------------
// Projection: lat/lng → local metres. +X east, +Z south (north = −Z).
// ---------------------------------------------------------------------------
function makeProjector(lat0, lng0) {
  const kx = M_PER_DEG * Math.cos(lat0 * RAD);
  return (lat, lng) => [(lng - lng0) * kx, -(lat - lat0) * M_PER_DEG];
}

// ---------------------------------------------------------------------------
// Source 1: Overpass API (mirrors, one attempt each; empty results = failure).
// ---------------------------------------------------------------------------
function buildOverpassQuery(lat, lng, r) {
  const a = `(around:${r},${lat},${lng})`;
  return [
    "[out:json][timeout:90];",
    "(",
    `  way["building"]${a};`,
    `  relation["building"]${a};`,
    `  way["highway"]${a};`,
    `  way["leisure"="park"]${a};`,
    `  way["landuse"="forest"]${a};`,
    `  way["natural"="wood"]${a};`,
    `  way["leisure"="nature_reserve"]${a};`,
    `  relation["landuse"="forest"]${a};`,
    `  relation["leisure"="park"]${a};`,
    `  relation["natural"="wood"]${a};`,
    `  relation["leisure"="nature_reserve"]${a};`,
    ");",
    "out geom;",
  ].join("\n");
}

async function tryOverpass(lat, lng, r) {
  const query = buildOverpassQuery(lat, lng, r);
  for (const mirror of OVERPASS_MIRRORS) {
    const host = new URL(mirror).host;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), MIRROR_TIMEOUT_MS);
    try {
      const res = await fetch(mirror, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
        body: `data=${encodeURIComponent(query)}`,
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.trimStart().startsWith("{")) throw new Error("non-JSON response (degraded mirror)");
      const json = JSON.parse(text);
      if (!Array.isArray(json.elements) || json.elements.length === 0) {
        throw new Error("empty result set (mirror data degraded)");
      }
      const ways = [];
      const relations = [];
      for (const el of json.elements) {
        if (el.type === "way") {
          ways.push({ id: String(el.id), tags: el.tags ?? {}, pts: (el.geometry ?? []).map((g) => [g.lat, g.lon]) });
        } else if (el.type === "relation") {
          relations.push({
            id: String(el.id),
            tags: el.tags ?? {},
            members: (el.members ?? [])
              .filter((m) => m.type === "way")
              .map((m) => ({ ref: String(m.ref ?? ""), role: m.role ?? "", pts: (m.geometry ?? []).map((g) => [g.lat, g.lon]) })),
          });
        }
      }
      return { endpoint: `Overpass (${host})`, ways, relations };
    } catch (err) {
      clearTimeout(timer);
      console.warn(`  ✘ ${host}: ${err && err.message ? err.message : err}`);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Source 2: OSM API 0.6 /map bbox — raw XML + minimal parser (flat, well-formed).
// ---------------------------------------------------------------------------
const xmlAttrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
const xmlTags = (body) => Object.fromEntries([...body.matchAll(/<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g)].map((x) => [x[1], x[2]]));

function parseOsmXml(xml) {
  const nodes = new Map();
  for (const m of xml.matchAll(/<node\s+([^>]*?)\/?>/g)) {
    const a = xmlAttrs(m[1]);
    if (a.id !== undefined && a.lat !== undefined) nodes.set(a.id, [parseFloat(a.lat), parseFloat(a.lon)]);
  }
  const ways = new Map();
  for (const m of xml.matchAll(/<way\s+([^>]*?)>([\s\S]*?)<\/way>/g)) {
    const a = xmlAttrs(m[1]);
    ways.set(a.id, {
      id: a.id,
      tags: xmlTags(m[2]),
      pts: [...m[2].matchAll(/<nd\s+ref="([^"]*)"\s*\/>/g)]
        .map((x) => nodes.get(x[1]))
        .filter(Boolean),
    });
  }
  const relations = new Map();
  for (const m of xml.matchAll(/<relation\s+([^>]*?)>([\s\S]*?)<\/relation>/g)) {
    const a = xmlAttrs(m[1]);
    relations.set(a.id, { id: a.id, tags: xmlTags(m[2]), members: [...m[2].matchAll(/<member\s+([^>]*?)\/>/g)].map((x) => xmlAttrs(x[1])) });
  }
  return { nodes, ways, relations };
}

async function tryOsmApi(lat, lng, r) {
  const dLat = r / M_PER_DEG;
  const dLng = r / (M_PER_DEG * Math.cos(lat * RAD));
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map((v) => v.toFixed(6)).join(",");
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${bbox}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const { nodes, ways, relations } = parseOsmXml(xml);
    if (ways.size === 0) throw new Error("parsed zero ways");
    const wayList = [];
    for (const w of ways.values()) wayList.push({ id: w.id, tags: w.tags, pts: w.pts });
    const relList = [];
    for (const rel of relations.values()) {
      relList.push({
        id: rel.id,
        tags: rel.tags,
        members: rel.members
          .filter((m) => m.type === "way")
          .map((m) => ({ ref: String(m.ref ?? ""), role: m.role ?? "", pts: ways.get(m.ref)?.pts ?? [] })),
      });
    }
    return { endpoint: "OSM API 0.6 /map (raw bbox)", ways: wayList, relations: relList, xmlBytes: xml.length };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Normalised processing → context records (shared by both live sources).
// ---------------------------------------------------------------------------
function greenKind(tags) {
  if (tags.leisure === "park") return "park";
  if (tags.landuse === "forest" || tags.natural === "wood" || tags.leisure === "nature_reserve") return "forest";
  return null;
}

function buildingHeight(tags) {
  const h = parseFloat(tags.height);
  if (Number.isFinite(h) && h > 2 && h < 300) return h;
  const levels = parseFloat(tags["building:levels"]);
  if (Number.isFinite(levels) && levels > 0) return levels * 3.1;
  return 12;
}

function processSource(source, cfg, project) {
  const { ways, relations } = source;
  const radius2 = cfg.radiusM * cfg.radiusM;
  const parcelIds = new Set(cfg.parcelWayIds);
  const aura = Object.values(auraRings(cfg));

  const minDist2 = (pts) => {
    let d2 = Infinity;
    for (const [x, z] of pts) d2 = Math.min(d2, x * x + z * z);
    return d2;
  };
  const closeRing = (pts) => (pts.length > 1 && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) ? [...pts, pts[0]] : pts);

  const buildings = [];
  const streets = [];
  const greens = [];
  const droppedParcel = [];
  const droppedFootprint = [];
  const processedWayIds = new Set();

  const addBuildingRing = (idPrefix, id, wayId, tags, latLngPts) => {
    if (latLngPts.length < 3) return;
    const pts = latLngPts.map(([la, lo]) => project(la, lo));
    if (minDist2(pts) > radius2) return; // outside the bake radius
    const fullId = `${idPrefix}/${id}`;
    if (wayId && parcelIds.has(wayId)) { droppedParcel.push(fullId); return; }
    const ring = openRing(pts);
    // Exact polygon test against footprint + wing + courtyard (with margin).
    if (aura.some((A) => polygonGap(A, ring) < cfg.marginM)) { droppedFootprint.push(fullId); return; }
    const b = { id: fullId, footprint: closeRing(pts).map(([x, z]) => [round1(x), round1(z)]) };
    if (tags.name) b.name = tags.name;
    b.heightM = round1(buildingHeight(tags));
    buildings.push(b);
  };

  // Standalone building ways first (a way that is also a relation member must not be doubled).
  for (const w of ways) {
    if (!w.tags.building) continue;
    processedWayIds.add(w.id);
    addBuildingRing("way", w.id, w.id, w.tags, w.pts);
  }
  for (const rel of relations) {
    if (!rel.tags.building) continue;
    let mi = 0;
    for (const m of rel.members) {
      mi++;
      if (m.role === "inner") continue; // holes stay filled — maquette style
      if (processedWayIds.has(m.ref)) continue; // already baked as a standalone way
      if (m.pts.length < 3) continue;
      addBuildingRing("rel", rel.members.length > 1 ? `${rel.id}#${mi}` : rel.id, m.ref, rel.tags, m.pts);
    }
  }

  for (const w of ways) {
    const hwy = w.tags.highway;
    if (!hwy || !HIGHWAY_KEEP.has(hwy)) continue;
    const pts = w.pts.map(([la, lo]) => project(la, lo));
    if (pts.length < 2 || minDist2(pts) > radius2) continue;
    const s = { id: `way/${w.id}`, highway: hwy, points: pts.map(([x, z]) => [round1(x), round1(z)]) };
    if (w.tags.name) s.name = w.tags.name;
    const tagged = parseFloat(w.tags.width);
    s.widthM = round1(Number.isFinite(tagged) && tagged > 2 && tagged < 60 ? tagged : HIGHWAY_WIDTH_M[hwy] ?? 9);
    streets.push(s);
  }

  const addGreenRing = (idPrefix, id, tags, latLngPts) => {
    const kind = greenKind(tags);
    if (!kind || latLngPts.length < 3) return;
    const pts = latLngPts.map(([la, lo]) => project(la, lo));
    if (minDist2(pts) > radius2) return;
    const g = { id: `${idPrefix}/${id}`, kind, points: closeRing(pts).map(([x, z]) => [round1(x), round1(z)]) };
    if (tags.name) g.name = tags.name;
    greens.push(g);
  };
  for (const w of ways) addGreenRing("way", w.id, w.tags, w.pts);
  for (const rel of relations) {
    for (const m of rel.members) {
      if (m.role === "inner") continue;
      addGreenRing("rel", rel.id, rel.tags, m.pts);
    }
  }

  return { buildings, streets, greens, droppedParcel, droppedFootprint };
}

const round1 = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------------------
// Source 3: deterministic block layout around Gostivarska 32.
// Used only when both live sources fail. Seeded → byte-identical every run.
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bearingVec = (deg) => [Math.sin(deg * RAD), -Math.cos(deg * RAD)]; // (east, z)

function buildFallbackLayout(cfg) {
  const rand = mulberry32(0xa0fa);
  const streets = [];
  const buildings = [];
  const greens = [];
  const aura = Object.values(auraRings(cfg));

  // Gostivarska (156°, ~26.7 m east of the parcel point) and Vojvode Stepe (~64 m west), both NNW–SSE.
  const dir = bearingVec(156.05);
  const perpW = [-dir[1], dir[0]]; // toward the west side
  const line = (offW, id, name, highway, widthM) => {
    const pts = [];
    for (let s = -480; s <= 480; s += 60) pts.push([round1(s * dir[0] + offW * perpW[0]), round1(s * dir[1] + offW * perpW[1])]);
    streets.push({ id, name, highway, widthM, points: pts });
    return pts;
  };
  const gost = line(-26.7, "fb/gost", "Gostivarska", "residential", 9);
  const vs = line(66, "fb/vs", "Vojvode Stepe", "secondary", 15);
  const vitDir = bearingVec(66.05);
  const vitPts = [];
  for (let s = -120; s <= 360; s += 60) vitPts.push([round1(-30 + s * vitDir[0] + 0), round1(72 + s * vitDir[1])]);
  streets.push({ id: "fb/vit", name: "Vitanovačka", highway: "tertiary", widthM: 12, points: vitPts });

  const lineGap = (R, pts, half) => polygonRibbonGap(R, pts, half);
  const addRow = (center, along, depth, height) => {
    const R = rectRing({ xMin: -along / 2, xMax: along / 2, zMin: -depth / 2, zMax: depth / 2 }, 180 - (156.05 - 90), center[0], center[1]);
    if (aura.some((A) => polygonGap(A, R) < 2)) return;
    if (lineGap(R, gost, 4.5) < 1 || lineGap(R, vs, 7.5) < 1 || lineGap(R, vitPts, 6) < 1) return;
    if (buildings.some((b) => polygonGap(openRing(b.footprint), R) < 1)) return;
    buildings.push({ id: `fb/b${buildings.length}`, footprint: [...R, R[0]].map(([x, z]) => [round1(x), round1(z)]), heightM: round1(height) });
  };
  for (let s = -460; s <= 460; s += 22) {
    for (const off of [-48, -38, -12, 12, 40, 52, 82, 96]) {
      const c = [s * dir[0] + off * perpW[0] + (rand() - 0.5) * 6, s * dir[1] + off * perpW[1] + (rand() - 0.5) * 6];
      if (Math.hypot(c[0], c[1]) > cfg.radiusM) continue;
      addRow(c, 13 + rand() * 7, 10 + rand() * 6, rand() < 0.12 ? 18 + rand() * 9 : 7 + rand() * 9);
    }
  }

  const parkPts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 40 * (0.8 + rand() * 0.4);
    parkPts.push([round1(-180 + r * Math.cos(a)), round1(-160 + r * Math.sin(a))]);
  }
  greens.push({ id: "fb/park", kind: "park", points: [...parkPts, parkPts[0]] });

  return { buildings, streets, greens, droppedParcel: [], droppedFootprint: [] };
}

// ---------------------------------------------------------------------------
// Reporting helpers
// ---------------------------------------------------------------------------
const STREET_NAME_PATTERNS = [
  ["Gostivarska", /гостиварск|gostivarsk/i],
  ["Vojvode Stepe", /степе|stepe/i],
  ["Vitanovačka", /витановачк|vitanova[čc]k/i],
  ["Kralja Vladimira", /краља владимира|kralja vladimira/i],
  ["Bulevar oslobođenja", /булевар ослобођења|bulevar oslobo[đd]/i],
];

function nearestSegmentInfo(pts) {
  let best = { dist: Infinity, bearing: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const L2 = dx * dx + dz * dz || 1e-9;
    let t = ((-x1) * dx + (-z1) * dz) / L2;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + t * dx, pz = z1 + t * dz;
    const dist = Math.hypot(px, pz);
    if (dist < best.dist) {
      // Axis bearing folded into [0°, 180°) — street direction is undirected.
      best = { dist, bearing: (((Math.atan2(dx, -dz) / RAD) % 180) + 180) % 180 };
    }
  }
  return best;
}

/** Closest kept building / street to each protected volume; returns the overlap count. */
function collisionReport(cfg, result) {
  const vols = Object.entries(auraRings(cfg)).map(([k, R]) => [`Aura ${k}`, R]);
  for (const p of cfg.phases) vols.push([p.id, phaseRing(cfg, p)]);
  let overlaps = 0;
  console.log("  collision report (gap in metres, <0 = overlap):");
  for (const [label, R] of vols) {
    let bBest = { gap: Infinity, id: "-" };
    for (const b of result.buildings) {
      const g = polygonGap(R, openRing(b.footprint));
      if (g < bBest.gap) bBest = { gap: g, id: b.id };
    }
    let sBest = { gap: Infinity, id: "-" };
    for (const s of result.streets) {
      const g = polygonRibbonGap(R, s.points, s.widthM / 2);
      if (g < sBest.gap) sBest = { gap: g, id: `${s.id}${s.name ? ` ${s.name}` : ""}` };
    }
    const bad = bBest.gap <= 0 || sBest.gap <= 0;
    if (bad) overlaps++;
    console.log(`    ${bad ? "✘" : "✔"} ${label.padEnd(16)} building ${bBest.gap.toFixed(2)} m (${bBest.id}) · street ${sBest.gap.toFixed(2)} m (${sBest.id})`);
  }
  for (let i = 0; i < vols.length; i++) {
    for (let j = i + 1; j < vols.length; j++) {
      const a = vols[i][0], b = vols[j][0];
      if (a.startsWith("Aura") && b.startsWith("Aura")) continue;
      if (polygonGap(vols[i][1], vols[j][1]) <= 0) {
        overlaps++;
        console.log(`    ✘ ${a} overlaps ${b}`);
      }
    }
  }
  return overlaps;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log("Aura Voždovac — Gostivarska 32 context bake");
  const cfg = await loadSiteConfig();
  console.log(`  config: lat ${cfg.lat}, lng ${cfg.lng}, radius ${cfg.radiusM} m, rotation ${cfg.rotationDeg}°, anchor (${cfg.anchorX}, ${cfg.anchorZ}), margin ${cfg.marginM} m`);
  console.log(`  parcel ways: ${cfg.parcelWayIds.join(", ")} · phases: ${cfg.phases.map((p) => p.id).join(", ") || "none"}`);

  const project = makeProjector(cfg.lat, cfg.lng);
  let source = null;

  console.log("  overpass mirrors:");
  try {
    source = await tryOverpass(cfg.lat, cfg.lng, cfg.radiusM);
  } catch (err) {
    console.warn(`  ✘ overpass stage threw: ${err && err.message ? err.message : err}`);
  }

  if (!source) {
    console.log("  → falling back to OSM API 0.6 /map bbox");
    try {
      source = await tryOsmApi(cfg.lat, cfg.lng, cfg.radiusM);
      console.log(`  ✔ ${source.endpoint} (${(source.xmlBytes / 1024 / 1024).toFixed(2)} MB XML)`);
    } catch (err) {
      console.warn(`  ✘ OSM API: ${err && err.message ? err.message : err}`);
    }
  } else {
    console.log(`  ✔ ${source.endpoint} (${source.ways.length} ways, ${source.relations.length} relations)`);
  }

  let result;
  let fallback = false;
  if (source) {
    result = processSource(source, cfg, project);
  } else {
    console.log("  → all live sources failed — writing deterministic fallback layout");
    result = buildFallbackLayout(cfg);
    fallback = true;
  }

  const forestCount = result.greens.filter((g) => g.kind === "forest").length;
  const parkCount = result.greens.length - forestCount;
  const namedStreets = result.streets.filter((s) => s.name).length;

  const context = {
    meta: {
      project: "Aura Voždovac — Gostivarska 32 surrounding context",
      generated: new Date().toISOString(),
      source: "OpenStreetMap contributors (ODbL)",
      endpoint: fallback ? "deterministic fallback layout (Gostivarska block approximation)" : source.endpoint,
      center: { lat: cfg.lat, lng: cfg.lng },
      radiusM: cfg.radiusM,
      frame: "+X east, +Z south (north = -Z), +Y up; origin = parcel point (Gostivarska 32)",
      exclusion: { parcelWayIds: cfg.parcelWayIds, droppedParcel: result.droppedParcel.length, droppedOnFootprint: result.droppedFootprint.length },
      counts: { buildings: result.buildings.length, streets: result.streets.length, greens: result.greens.length },
      fallback,
    },
    buildings: result.buildings,
    streets: result.streets,
    greens: result.greens,
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  const json = JSON.stringify(context);
  await writeFile(OUT_PATH, json, "utf8");

  console.log(`  ✔ buildings: ${result.buildings.length} kept · parcel dropped: ${result.droppedParcel.join(", ") || "none"} · footprint dropped: ${result.droppedFootprint.join(", ") || "none"}`);
  const missing = cfg.parcelWayIds.filter((id) => !result.droppedParcel.includes(`way/${id}`));
  if (!fallback && missing.length) console.warn(`  ! parcel ways not found in the source: ${missing.join(", ")}`);
  console.log(`  ✔ streets: ${result.streets.length} ways (${namedStreets} named)`);
  console.log(`  ✔ greens: ${result.greens.length} polygons (${forestCount} forest, ${parkCount} park)`);
  for (const [label, re] of STREET_NAME_PATTERNS) {
    let best = null;
    for (const s of result.streets) {
      if (!s.name || !re.test(s.name)) continue;
      const info = nearestSegmentInfo(s.points);
      if (!best || info.dist < best.dist) best = info;
    }
    if (best) {
      console.log(`  • ${label}: nearest axis bearing ${best.bearing.toFixed(1)}°/${(best.bearing + 180).toFixed(1)}°, ${best.dist.toFixed(0)} m from parcel point`);
    } else {
      console.log(`  • ${label}: not present within ${cfg.radiusM} m`);
    }
  }
  const overlaps = collisionReport(cfg, result);
  if (overlaps > 0) {
    console.warn(`  ✘ ${overlaps} collision(s) — adjust site-config.ts`);
    process.exitCode = 1;
  } else {
    console.log("  ✔ no collisions with the parcel, courtyard or phases");
  }
  console.log(`  ✔ wrote ${OUT_PATH} (${(json.length / 1024).toFixed(0)} KB)`);
}

main().catch((err) => {
  console.error("bake failed:", err);
  process.exitCode = 1;
});
