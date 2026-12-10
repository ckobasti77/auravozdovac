/**
 * Aura Voždovac — Prva faza: unit catalog (src/data/aura-units.json).
 * Regenerate from docs/3d/aura-building-spec.json; edit `units` by hand for the client table.
 */

export type UnitType = "apartment" | "commercial";

export type UnitOrientation = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export type UnitStatus = "available" | "reserved" | "sold";

/** Repeatable floorplan archetypes; suffix ≈ net m². */
export type FloorplanType =
  | "studio-34"
  | "1bed-52"
  | "1bed-65"
  | "2bed-68"
  | "2bed-85"
  | "3bed-86"
  | "3bed-108"
  | "penthouse-102"
  | "penthouse-129"
  | "commercial-78"
  | "commercial-95"
  | "commercial-210"
  | "commercial-607";

/** 0 = commercial (no rooms); apartment structures 1.0–4.0 from the spec. */
export type RoomCount = 0 | 1 | 1.5 | 2 | 2.5 | 3 | 4;

/** [x, y, z] in Blender world metres, +Z up (convert to Y-up for Three.js). */
export type Vec3 = [number, number, number];

export interface AuraUnit {
  /** Catalog id: "A-101"…"A-707", "L-01"…"L-04". */
  id: string;
  /** Exact node/mesh name in aura-vozdovac.glb: "UNIT_F01_01"…"UNIT_F07_71", "COMM_PR_01"…"COMM_PR_04". */
  meshName: string;
  type: UnitType;
  /** 0 = ground floor (PR), 1–7 = residential floors. */
  floor: number;
  rooms: RoomCount;
  /** Net interior area, m². */
  areaNeto: number;
  /** Loggia (1–5) / terrace share (6–7), m²; 0 for commercial. */
  areaTerrace: number;
  /** areaNeto + areaTerrace, m². */
  areaTotal: number;
  orientation: UnitOrientation;
  status: UnitStatus;
  /** EUR, or null for "Na upit" (on request). */
  priceEur: number | null;
  /** Gratis ostava uz kupovinu većih stanova (≥ 65 m²), per site text. */
  hasFreeStorage: boolean;
  floorplanType: FloorplanType;
  /** "Pogled sa terase" camera position; null for commercial. */
  terraceCameraPos: Vec3 | null;
  /** "Pogled sa terase" camera target; null for commercial. */
  terraceCameraTarget: Vec3 | null;
  /**
   * Optional client-supplied architectural floorplan (PDF/PNG URL). When set,
   * the viewer shows this instead of the generated SVG floorplan.
   */
  customFloorplanUrl?: string;
}

export interface AuraUnitsFile {
  meta: {
    project: string;
    generated: string;
    source: string;
    glb: string;
    meshNameConvention: string;
    floorNodeConvention: string;
    counts: { apartments: number; commercial: number; total: number };
    statusMix: Record<UnitStatus, number>;
    notes: string[];
  };
  units: AuraUnit[];
}
