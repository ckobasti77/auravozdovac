/**
 * Aura Voždovac — site configuration (Gostivarska 32, Voždovac, Beograd).
 *
 * Single source of truth for the 3D context and the sun simulation:
 * - parcel coordinates (Gostivarska 32, OSM way/400904464),
 * - Aura building rotation + anchor inside the true-north context frame,
 * - the OSM ways that sit on the assembled parcel (demolished, never baked),
 * - Faza 2 / Faza 3 placement.
 *
 * The OSM bake script (scripts/fetch-trosarina-osm.mjs) parses this file —
 * change values here only, never in the script.
 *
 * TWO FRAMES (both Y-up, metres):
 *   TRUE frame  — the baked context JSON: +X = true east, −Z = true north,
 *                 origin = parcelCenter. Used by the OSM bake and the sun.
 *   SCENE frame — the exported aura-vozdovac.glb, mounted unrotated at the
 *                 origin (hitboxes, unit proxies and the show flat rely on it
 *                 being axis-aligned). The street facade faces scene +Z.
 *   true → scene:  p_scene = R(−θ) · (p_true − anchor),  θ = buildingRotationDeg.
 *   The context is therefore rendered inside an inverse transform group, and
 *   true-frame directions (the sun) go through trueDirToScene().
 *
 * Derivation (OSM, measured 2026-12-10):
 *   Gostivarska (way/392523667) runs NNW–SSE in front of no. 32 with axis
 *   bearing 336.05°/156.05°; the parcel lies on its WEST side, so the street
 *   facade faces 156.05° − 90° = 66.05° (ENE). The GLB facade natively faces
 *   180°, therefore θ = 180° − 66.05° ≈ 114°.
 *   The 43.2 m facade does not fit no. 32's ~15.6 m frontage alone: the
 *   parcel is assembled from nos. 30, 32 and 34 (parcelOsmWayIds). The anchor
 *   was solved with exact polygon-overlap checks (footprint + wing + courtyard
 *   vs every other OSM building and street ribbon): ≥ 1.1 m clearance all round.
 */

/** The unit that hosts the furnished show flat ("ogledni stan"). */
export const SHOWFLAT_UNIT_ID = "A-504";

/** A future phase volume (Faza 2 / Faza 3). */
export interface FuturePhase {
  id: "faza2" | "faza3";
  /** Badge text shown above the volume. */
  label: string;
  /** Volume centre in TRUE-frame metres [x, z]; the base sits on y = 0. */
  position: [number, number];
  /** Volume size [width, height, depth] in metres, in the phase's local frame. */
  size: [number, number, number];
  /**
   * Extra Y rotation (degrees) on top of SITE_CONFIG.buildingRotationDeg —
   * 0 = parallel to Phase 1.
   */
  rotationDeg?: number;
}

export interface SiteConfig {
  /** Parcel point — Gostivarska 32, Voždovac, Beograd (OSM way/400904464). TRUE-frame origin. */
  parcelCenter: { lat: number; lng: number };
  /**
   * Y-axis rotation (degrees) of the Aura building in the TRUE frame.
   * 0° = street facade faces due south (the GLB's native orientation).
   * Positive = counter-clockwise seen from above (facade bearing swings toward east).
   * Real-world facade bearing = 180° − buildingRotationDeg.
   */
  buildingRotationDeg: number;
  /**
   * Position of the GLB origin (main-block SW corner at PR finished floor, per
   * docs/3d/aura-building-spec.json → coordinateSystem) in the TRUE frame, metres.
   */
  auraModelAnchor: { x: number; z: number };
  /** OSM bake radius around the parcel point (metres). */
  contextRadiusM: number;
  /** OSM way IDs standing on the assembled parcel (nos. 30, 32, 34) — never baked. */
  parcelOsmWayIds: string[];
  /** Any other OSM building closer than this to the footprint/courtyard is dropped (metres). */
  footprintMarginM: number;
  /** Faza 2 / Faza 3 volumes — subtle milky-glass placeholders. */
  futurePhases: FuturePhase[];
}

export const SITE_CONFIG: SiteConfig = {
  parcelCenter: { lat: 44.7782, lng: 20.474879 },
  buildingRotationDeg: 114,
  auraModelAnchor: { x: 17.3, z: 4.2 },
  contextRadiusM: 500,
  parcelOsmWayIds: ["400904463", "400904464", "400904465"],
  footprintMarginM: 1,
  futurePhases: [
    // Surface car park south of Vojvode Stepe 141 (OSM way/916917544).
    { id: "faza2", label: "FAZA 2 — USKORO", position: [40, 120], size: [28, 19, 14], rotationDeg: -90 },
    // Open ground between Vitanovačka and Vojvode Stepe 139.
    { id: "faza3", label: "FAZA 3 — USKORO", position: [-4, 88], size: [34, 23, 16] },
  ],
};

/**
 * Aura building footprint in the GLB-local frame, relative to the model anchor
 * (docs/3d/aura-building-spec.json → massing): main block x 0→34.2, z −13.5→0
 * (courtyard to the rear, −Z); west wing x −9→0, z −13.5→+6 (protrudes toward
 * the street). AURA_FOOTPRINT_RECT is the bounding rectangle of both.
 */
export const AURA_FOOTPRINT_RECT = { xMin: -9, xMax: 34.2, zMin: -13.5, zMax: 6 } as const;
export const AURA_MAIN_BLOCK_RECT = { xMin: 0, xMax: 34.2, zMin: -13.5, zMax: 0 } as const;
export const AURA_WING_RECT = { xMin: -9, xMax: 0, zMin: -13.5, zMax: 6 } as const;
/** Rear courtyard kept free of context buildings (GLB-local frame). */
export const AURA_COURTYARD_RECT = { xMin: 0, xMax: 34.2, zMin: -21.5, zMax: -13.5 } as const;

const RAD = Math.PI / 180;

/** TRUE-frame point → SCENE (GLB) frame: R(−θ)·(p − anchor). */
export function trueToScene(x: number, z: number): [number, number] {
  const { x: ax, z: az } = SITE_CONFIG.auraModelAnchor;
  return trueDirToScene(x - ax, z - az);
}

/** TRUE-frame direction → SCENE (GLB) frame (rotation only). */
export function trueDirToScene(dx: number, dz: number): [number, number] {
  const theta = SITE_CONFIG.buildingRotationDeg * RAD;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return [dx * cos - dz * sin, dx * sin + dz * cos];
}

/** GLB-local (SCENE) point → TRUE frame: anchor + R(θ)·p. */
export function sceneToTrue(x: number, z: number): [number, number] {
  const theta = SITE_CONFIG.buildingRotationDeg * RAD;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const { x: ax, z: az } = SITE_CONFIG.auraModelAnchor;
  return [ax + x * cos + z * sin, az - x * sin + z * cos];
}

/**
 * Aura building centroid in the SCENE frame (the GLB is mounted unrotated at
 * the origin) — the natural shadow/camera target.
 */
export function getAuraBuildingCenter(): { x: number; y: number; z: number } {
  // Footprint centroid of main block + wing (areas 461.7 m² + 175.5 m²).
  const cx = (461.7 * 17.1 + 175.5 * -4.5) / 637.2; // ≈ 11.17
  const cz = (461.7 * -6.75 + 175.5 * -3.75) / 637.2; // ≈ −5.92
  return {
    x: cx,
    y: 8, // mid-height of the 26.3 m parapet — frames shadows on the whole block
    z: cz,
  };
}
