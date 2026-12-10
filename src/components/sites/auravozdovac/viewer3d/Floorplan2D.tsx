"use client";

/**
 * Floorplan2D — clean, proportional architectural SVG floorplans generated
 * from the unit's `floorplanType` archetype in aura-units.json.
 *
 * Hard rules honoured:
 *  - strictly rectilinear walls (load-bearing envelope + partitions), no triangles;
 *  - door-opening symbols (leaf + quarter arc), window symbols (glass lines);
 *  - every room labelled with its name and area; room areas are scaled so they
 *    sum exactly to the unit's `areaNeto` (uniform scale s = √(areaNeto/Σ));
 *  - compass rose rotated by the unit's `orientation` (SVG rotate = bearing − 180,
 *    derived from "facade edge = plan bottom"); a copper chevron marks the facade;
 *  - a metric scale bar (2 / 5 / 10 m by plan width) and the unit id caption.
 *
 * If the unit carries `customFloorplanUrl` (client-supplied architectural plan),
 * that image is shown instead — drop a URL into aura-units.json and it appears.
 */
import { useMemo, type ReactElement } from "react";
import type { Locale } from "@/lib/aura/nav";
import { ORIENTATION_BEARING } from "@/lib/aura3d/sun";
import { aura3dText } from "@/lib/aura3d/i18n";
import type { Aura3dText } from "@/lib/aura3d/i18n";
import type { AuraUnit } from "@/types/aura-units";

// ---------------------------------------------------------------------------
// Archetype data (design metres; rooms tile the envelope exactly)
// ---------------------------------------------------------------------------

type RoomKey = "hall" | "bath" | "living" | "bed1" | "bed2" | "bed3" | "space" | "wc";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RoomSpec {
  k: RoomKey;
  rects: Rect[];
}

/** Door opening in a wall. axis "h": wall runs along x at y=wall, opening centered at x=at.
 *  axis "v": wall runs along y at x=wall, opening centered at y=at. Hinge sits at the
 *  opening's start (min side); `swing` is the quadrant the leaf sweeps into. */
interface DoorSpec {
  axis: "h" | "v";
  wall: number;
  at: number;
  w: number;
  swing: "up" | "down" | "left" | "right";
  double?: boolean;
}

interface WinSpec {
  axis: "h" | "v";
  wall: number;
  at: number;
  len: number;
}

interface Archetype {
  W: number;
  D: number;
  rooms: RoomSpec[];
  doors: DoorSpec[];
  windows: WinSpec[];
  /** Loggia/terrace strip depth in metres (facade side, y = D). null = none. */
  terrace: number | null;
}

const ARCHETYPES: Record<AuraUnit["floorplanType"], Archetype> = {
  "studio-34": {
    W: 5.2,
    D: 6.5,
    rooms: [
      { k: "bath", rects: [{ x: 0, y: 0, w: 2.4, h: 2.4 }] },
      { k: "hall", rects: [{ x: 2.4, y: 0, w: 1.5, h: 2.4 }] },
      {
        k: "living",
        rects: [
          { x: 0, y: 2.4, w: 5.2, h: 4.1 },
          { x: 3.9, y: 0, w: 1.3, h: 2.4 },
        ],
      },
    ],
    doors: [
      { axis: "h", wall: 0, at: 3.15, w: 0.9, swing: "down" },
      { axis: "h", wall: 2.4, at: 3.15, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.4, at: 1.2, w: 0.8, swing: "left" },
      { axis: "h", wall: 6.5, at: 2.6, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 6.5, at: 0.9, len: 1.2 },
      { axis: "h", wall: 6.5, at: 4.3, len: 0.9 },
      { axis: "h", wall: 0, at: 1.2, len: 1.0 },
      { axis: "v", wall: 5.2, at: 4.4, len: 2.2 },
      { axis: "v", wall: 0, at: 4.5, len: 2.0 },
    ],
    terrace: 1.3,
  },
  "1bed-52": {
    W: 6.6,
    D: 8.0,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 1.6, h: 3.0 }] },
      { k: "bath", rects: [{ x: 1.6, y: 0, w: 1.8, h: 3.0 }] },
      { k: "bed1", rects: [{ x: 3.4, y: 0, w: 3.2, h: 3.0 }] },
      { k: "living", rects: [{ x: 0, y: 3.0, w: 6.6, h: 5.0 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 0.8, w: 0.9, swing: "down" },
      { axis: "v", wall: 1.6, at: 1.5, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.0, at: 5.0, w: 0.9, swing: "up" },
      { axis: "h", wall: 8.0, at: 3.3, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 8.0, at: 1.3, len: 1.6 },
      { axis: "h", wall: 0, at: 5.0, len: 1.6 },
      { axis: "h", wall: 0, at: 2.5, len: 0.9 },
      { axis: "v", wall: 6.6, at: 5.0, len: 2.4 },
      { axis: "v", wall: 0, at: 5.2, len: 2.0 },
    ],
    terrace: 1.3,
  },
  "1bed-65": {
    W: 7.2,
    D: 9.0,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 1.8, h: 3.2 }] },
      { k: "bath", rects: [{ x: 1.8, y: 0, w: 2.0, h: 3.2 }] },
      { k: "bed1", rects: [{ x: 3.8, y: 0, w: 3.4, h: 3.2 }] },
      { k: "living", rects: [{ x: 0, y: 3.2, w: 7.2, h: 5.8 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 0.9, w: 0.9, swing: "down" },
      { axis: "v", wall: 1.8, at: 1.6, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.2, at: 5.5, w: 0.9, swing: "up" },
      { axis: "h", wall: 9.0, at: 3.6, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 9.0, at: 1.5, len: 2.4 },
      { axis: "h", wall: 0, at: 5.5, len: 1.8 },
      { axis: "h", wall: 0, at: 2.8, len: 1.0 },
      { axis: "v", wall: 7.2, at: 5.6, len: 2.8 },
      { axis: "v", wall: 0, at: 5.8, len: 2.4 },
    ],
    terrace: 1.6,
  },
  "2bed-68": {
    W: 7.8,
    D: 8.8,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 1.8, h: 3.0 }] },
      { k: "bath", rects: [{ x: 1.8, y: 0, w: 1.8, h: 3.0 }] },
      { k: "bed1", rects: [{ x: 3.6, y: 0, w: 4.2, h: 3.0 }] },
      { k: "living", rects: [{ x: 0, y: 3.0, w: 5.6, h: 5.8 }] },
      { k: "bed2", rects: [{ x: 5.6, y: 3.0, w: 2.2, h: 5.8 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 0.9, w: 0.9, swing: "down" },
      { axis: "v", wall: 1.8, at: 1.5, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.0, at: 4.6, w: 0.9, swing: "up" },
      { axis: "v", wall: 5.6, at: 4.4, w: 0.85, swing: "right" },
      { axis: "h", wall: 8.8, at: 2.8, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 8.8, at: 1.0, len: 1.4 },
      { axis: "h", wall: 8.8, at: 6.7, len: 1.6 },
      { axis: "h", wall: 0, at: 5.7, len: 2.0 },
      { axis: "h", wall: 0, at: 2.7, len: 0.9 },
      { axis: "v", wall: 7.8, at: 1.5, len: 1.6 },
      { axis: "v", wall: 7.8, at: 5.5, len: 2.0 },
      { axis: "v", wall: 0, at: 5.5, len: 2.4 },
    ],
    terrace: 1.3,
  },
  "2bed-85": {
    W: 8.6,
    D: 9.9,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 2.0, h: 3.3 }] },
      { k: "bath", rects: [{ x: 2.0, y: 0, w: 2.0, h: 3.3 }] },
      { k: "bed1", rects: [{ x: 4.0, y: 0, w: 4.6, h: 3.3 }] },
      {
        k: "living",
        rects: [
          { x: 0, y: 3.3, w: 5.4, h: 6.6 },
          { x: 5.4, y: 3.3, w: 3.2, h: 2.2 },
        ],
      },
      { k: "bed2", rects: [{ x: 5.4, y: 5.5, w: 3.2, h: 4.4 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 1.0, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.0, at: 1.65, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.3, at: 4.7, w: 0.9, swing: "up" },
      { axis: "v", wall: 5.4, at: 7.7, w: 0.85, swing: "right" },
      { axis: "h", wall: 9.9, at: 2.7, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 9.9, at: 0.9, len: 1.4 },
      { axis: "h", wall: 9.9, at: 7.0, len: 1.8 },
      { axis: "h", wall: 0, at: 6.3, len: 2.2 },
      { axis: "h", wall: 0, at: 3.0, len: 1.0 },
      { axis: "v", wall: 8.6, at: 1.65, len: 1.8 },
      { axis: "v", wall: 8.6, at: 7.7, len: 2.2 },
      { axis: "v", wall: 0, at: 6.0, len: 2.8 },
    ],
    terrace: 1.6,
  },
  "3bed-86": {
    W: 9.0,
    D: 9.6,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 2.0, h: 3.2 }] },
      { k: "bath", rects: [{ x: 2.0, y: 0, w: 2.0, h: 3.2 }] },
      { k: "bed1", rects: [{ x: 4.0, y: 0, w: 2.5, h: 3.2 }] },
      { k: "bed2", rects: [{ x: 6.5, y: 0, w: 2.5, h: 3.2 }] },
      {
        k: "living",
        rects: [
          { x: 0, y: 3.2, w: 6.0, h: 6.4 },
          { x: 6.0, y: 3.2, w: 3.0, h: 2.4 },
        ],
      },
      { k: "bed3", rects: [{ x: 6.0, y: 5.6, w: 3.0, h: 4.0 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 1.0, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.0, at: 1.6, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.2, at: 5.2, w: 0.9, swing: "up" },
      { axis: "h", wall: 3.2, at: 7.5, w: 0.85, swing: "up" },
      { axis: "v", wall: 6.0, at: 7.6, w: 0.85, swing: "right" },
      { axis: "h", wall: 9.6, at: 3.0, w: 1.8, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 9.6, at: 1.0, len: 1.6 },
      { axis: "h", wall: 9.6, at: 7.5, len: 1.8 },
      { axis: "h", wall: 0, at: 5.25, len: 1.6 },
      { axis: "h", wall: 0, at: 7.75, len: 1.6 },
      { axis: "h", wall: 0, at: 3.0, len: 1.0 },
      { axis: "v", wall: 9.0, at: 1.6, len: 1.6 },
      { axis: "v", wall: 9.0, at: 7.6, len: 2.0 },
      { axis: "v", wall: 0, at: 6.0, len: 2.6 },
    ],
    terrace: 1.3,
  },
  "3bed-108": {
    W: 10.2,
    D: 10.6,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 2.2, h: 3.4 }] },
      { k: "bath", rects: [{ x: 2.2, y: 0, w: 2.2, h: 3.4 }] },
      { k: "bed1", rects: [{ x: 4.4, y: 0, w: 3.0, h: 3.4 }] },
      { k: "bed2", rects: [{ x: 7.4, y: 0, w: 2.8, h: 3.4 }] },
      {
        k: "living",
        rects: [
          { x: 0, y: 3.4, w: 6.8, h: 7.2 },
          { x: 6.8, y: 3.4, w: 3.4, h: 2.6 },
        ],
      },
      { k: "bed3", rects: [{ x: 6.8, y: 6.0, w: 3.4, h: 4.6 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 1.1, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.2, at: 1.7, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.4, at: 5.9, w: 0.9, swing: "up" },
      { axis: "h", wall: 3.4, at: 8.5, w: 0.85, swing: "up" },
      { axis: "v", wall: 6.8, at: 8.3, w: 0.85, swing: "right" },
      { axis: "h", wall: 10.6, at: 3.4, w: 2.2, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 10.6, at: 1.1, len: 1.8 },
      { axis: "h", wall: 10.6, at: 8.5, len: 2.0 },
      { axis: "h", wall: 0, at: 5.9, len: 1.8 },
      { axis: "h", wall: 0, at: 8.8, len: 1.6 },
      { axis: "h", wall: 0, at: 3.3, len: 1.0 },
      { axis: "v", wall: 10.2, at: 1.7, len: 1.8 },
      { axis: "v", wall: 10.2, at: 8.3, len: 2.4 },
      { axis: "v", wall: 0, at: 6.4, len: 3.0 },
    ],
    terrace: 1.6,
  },
  "penthouse-102": {
    W: 9.4,
    D: 10.9,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 2.2, h: 3.4 }] },
      { k: "bath", rects: [{ x: 2.2, y: 0, w: 2.0, h: 3.4 }] },
      { k: "bed1", rects: [{ x: 4.2, y: 0, w: 3.2, h: 3.4 }] },
      { k: "bed2", rects: [{ x: 7.4, y: 0, w: 2.0, h: 3.4 }] },
      { k: "living", rects: [{ x: 0, y: 3.4, w: 9.4, h: 7.5 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 1.1, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.2, at: 1.7, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.4, at: 5.8, w: 0.9, swing: "up" },
      { axis: "h", wall: 3.4, at: 8.4, w: 0.85, swing: "up" },
      { axis: "h", wall: 10.9, at: 4.2, w: 2.4, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 10.9, at: 1.6, len: 2.6 },
      { axis: "h", wall: 10.9, at: 8.4, len: 1.6 },
      { axis: "h", wall: 0, at: 5.8, len: 2.0 },
      { axis: "h", wall: 0, at: 3.2, len: 1.0 },
      { axis: "v", wall: 9.4, at: 1.7, len: 1.6 },
      { axis: "v", wall: 0, at: 6.6, len: 3.2 },
    ],
    terrace: 2.6,
  },
  "penthouse-129": {
    W: 10.8,
    D: 11.9,
    rooms: [
      { k: "hall", rects: [{ x: 0, y: 0, w: 2.4, h: 3.5 }] },
      { k: "bath", rects: [{ x: 2.4, y: 0, w: 2.2, h: 3.5 }] },
      { k: "bed1", rects: [{ x: 4.6, y: 0, w: 3.2, h: 3.5 }] },
      { k: "bed2", rects: [{ x: 7.8, y: 0, w: 3.0, h: 3.5 }] },
      {
        k: "living",
        rects: [
          { x: 0, y: 3.5, w: 7.4, h: 8.4 },
          { x: 7.4, y: 3.5, w: 3.4, h: 3.4 },
        ],
      },
      { k: "bed3", rects: [{ x: 7.4, y: 6.9, w: 3.4, h: 5.0 }] },
    ],
    doors: [
      { axis: "h", wall: 0, at: 1.2, w: 0.9, swing: "down" },
      { axis: "v", wall: 2.4, at: 1.75, w: 0.8, swing: "right" },
      { axis: "h", wall: 3.5, at: 6.2, w: 0.9, swing: "up" },
      { axis: "h", wall: 3.5, at: 9.1, w: 0.85, swing: "up" },
      { axis: "v", wall: 7.4, at: 9.4, w: 0.85, swing: "right" },
      { axis: "h", wall: 11.9, at: 3.8, w: 2.6, swing: "up" },
    ],
    windows: [
      { axis: "h", wall: 11.9, at: 1.2, len: 2.0 },
      { axis: "h", wall: 11.9, at: 9.1, len: 2.2 },
      { axis: "h", wall: 0, at: 6.2, len: 2.0 },
      { axis: "h", wall: 0, at: 9.3, len: 1.8 },
      { axis: "h", wall: 0, at: 3.5, len: 1.0 },
      { axis: "v", wall: 10.8, at: 1.75, len: 2.0 },
      { axis: "v", wall: 10.8, at: 9.4, len: 2.6 },
      { axis: "v", wall: 0, at: 7.0, len: 3.4 },
    ],
    terrace: 3.2,
  },
  "commercial-78": {
    W: 9.0,
    D: 8.6,
    rooms: [{ k: "space", rects: [{ x: 0, y: 0, w: 9.0, h: 8.6 }] }],
    doors: [{ axis: "h", wall: 8.6, at: 4.5, w: 2.6, swing: "up", double: true }],
    windows: [
      { axis: "h", wall: 8.6, at: 1.6, len: 2.4 },
      { axis: "h", wall: 8.6, at: 7.4, len: 2.4 },
      { axis: "h", wall: 0, at: 2.0, len: 2.0 },
      { axis: "h", wall: 0, at: 6.5, len: 2.0 },
      { axis: "v", wall: 9.0, at: 4.3, len: 2.4 },
      { axis: "v", wall: 0, at: 4.3, len: 2.4 },
    ],
    terrace: null,
  },
  "commercial-95": {
    W: 9.5,
    D: 10.0,
    rooms: [{ k: "space", rects: [{ x: 0, y: 0, w: 9.5, h: 10.0 }] }],
    doors: [{ axis: "h", wall: 10.0, at: 4.75, w: 2.8, swing: "up", double: true }],
    windows: [
      { axis: "h", wall: 10.0, at: 1.7, len: 2.4 },
      { axis: "h", wall: 10.0, at: 7.8, len: 2.4 },
      { axis: "h", wall: 0, at: 2.2, len: 2.2 },
      { axis: "h", wall: 0, at: 7.0, len: 2.2 },
      { axis: "v", wall: 9.5, at: 5.0, len: 2.8 },
      { axis: "v", wall: 0, at: 5.0, len: 2.8 },
    ],
    terrace: null,
  },
  "commercial-210": {
    W: 14.0,
    D: 15.0,
    rooms: [
      {
        k: "space",
        rects: [
          { x: 0, y: 0, w: 14.0, h: 12.6 },
          { x: 0, y: 12.6, w: 12.0, h: 2.4 },
        ],
      },
      { k: "wc", rects: [{ x: 12.0, y: 12.6, w: 2.0, h: 2.4 }] },
    ],
    doors: [
      { axis: "h", wall: 15.0, at: 3.0, w: 3.0, swing: "up", double: true },
      { axis: "h", wall: 12.6, at: 13.0, w: 0.85, swing: "down" },
    ],
    windows: [
      { axis: "h", wall: 15.0, at: 0.8, len: 1.4 },
      { axis: "h", wall: 15.0, at: 6.0, len: 4.4 },
      { axis: "h", wall: 15.0, at: 10.2, len: 1.6 },
      { axis: "h", wall: 0, at: 2.5, len: 3.0 },
      { axis: "h", wall: 0, at: 7.0, len: 3.0 },
      { axis: "h", wall: 0, at: 11.5, len: 3.0 },
      { axis: "v", wall: 14.0, at: 3.0, len: 3.0 },
      { axis: "v", wall: 14.0, at: 9.0, len: 3.0 },
      { axis: "v", wall: 0, at: 3.0, len: 3.0 },
      { axis: "v", wall: 0, at: 9.0, len: 3.0 },
    ],
    terrace: null,
  },
  "commercial-607": {
    W: 21.0,
    D: 28.9,
    rooms: [
      {
        k: "space",
        rects: [
          { x: 0, y: 0, w: 21.0, h: 26.5 },
          { x: 0, y: 26.5, w: 19.0, h: 2.4 },
        ],
      },
      { k: "wc", rects: [{ x: 19.0, y: 26.5, w: 2.0, h: 2.4 }] },
    ],
    doors: [
      { axis: "h", wall: 28.9, at: 4.5, w: 3.6, swing: "up", double: true },
      { axis: "h", wall: 26.5, at: 20.0, w: 0.9, swing: "down" },
    ],
    windows: [
      { axis: "h", wall: 28.9, at: 1.2, len: 2.0 },
      { axis: "h", wall: 28.9, at: 9.5, len: 8.0 },
      { axis: "h", wall: 28.9, at: 16.5, len: 2.0 },
      { axis: "h", wall: 0, at: 3.0, len: 4.0 },
      { axis: "h", wall: 0, at: 9.5, len: 4.0 },
      { axis: "h", wall: 0, at: 16.0, len: 4.0 },
      { axis: "v", wall: 21.0, at: 4.0, len: 4.0 },
      { axis: "v", wall: 21.0, at: 12.0, len: 4.0 },
      { axis: "v", wall: 21.0, at: 20.0, len: 4.0 },
      { axis: "v", wall: 0, at: 4.0, len: 4.0 },
      { axis: "v", wall: 0, at: 12.0, len: 4.0 },
      { axis: "v", wall: 0, at: 20.0, len: 4.0 },
    ],
    terrace: null,
  },
};

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

const PAPER = "#f6f0e4";
const WALL = "#1b3a3a";
const GLASS = "#9db8c9";
const MUTED = "#7a6a58";
const COPPER = "#C8956C";
const TERRACE_FILL = "#ead9c2";
const ENVELOPE_THICK = 0.24;
const PARTITION_THICK = 0.12;

type RoomLabelKey =
  | "living"
  | "bathroom"
  | "hall"
  | "bedroom"
  | "bedroom2"
  | "bedroom3"
  | "commercialSpace"
  | "wc";

const ROOM_LABEL_KEY: Record<RoomKey, RoomLabelKey> = {
  hall: "hall",
  bath: "bathroom",
  living: "living",
  bed1: "bedroom",
  bed2: "bedroom2",
  bed3: "bedroom3",
  space: "commercialSpace",
  wc: "wc",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Floorplan2D({
  unit,
  locale,
  className,
}: {
  unit: AuraUnit;
  locale: Locale;
  className?: string;
}) {
  const t = aura3dText(locale);
  const svg = useMemo(
    () => (unit.customFloorplanUrl ? null : buildSvg(unit, t, locale)),
    [unit, t, locale],
  );

  if (unit.customFloorplanUrl) {
    return (
      <img
        src={unit.customFloorplanUrl}
        alt={`${unit.id} — ${t.pdf.title}`}
        className={className ?? "w-full h-auto"}
      />
    );
  }

  return <div className={className}>{svg}</div>;
}

// ---------------------------------------------------------------------------
// SVG builder
// ---------------------------------------------------------------------------

function buildSvg(unit: AuraUnit, t: Aura3dText, locale: Locale): ReactElement {
  const arch = ARCHETYPES[unit.floorplanType];
  const nominal = arch.rooms.reduce(
    (sum, r) => sum + r.rects.reduce((a, rect) => a + rect.w * rect.h, 0),
    0,
  );
  const s = Math.sqrt(unit.areaNeto / nominal); // uniform scale so rooms sum to areaNeto

  const W = arch.W * s;
  const D = arch.D * s;
  const terraceD = arch.terrace !== null ? arch.terrace * s : 0;

  const ML = 1.5;
  const MR = 3.3;
  const MT = 2.7;
  const MB = 2.5;
  const viewBox = `${-ML} ${-MT} ${W + ML + MR} ${D + terraceD + MT + MB}`;

  const els: ReactElement[] = [];

  // -- terrace / loggia strip (facade side, below the envelope) --------------
  if (arch.terrace !== null) {
    const isTerrace = unit.floor >= 6;
    const label = isTerrace ? t.rooms.terrace : t.rooms.loggia;
    els.push(
      <g key="terrace">
        <rect x={0} y={D} width={W} height={terraceD} fill={TERRACE_FILL} />
        {/* balustrade: outer + inner rail, posts */}
        <line x1={0} y1={D + terraceD - 0.05} x2={W} y2={D + terraceD - 0.05} stroke={WALL} strokeWidth={0.05} />
        <line x1={0} y1={D + terraceD - 0.24} x2={W} y2={D + terraceD - 0.24} stroke={WALL} strokeWidth={0.03} opacity={0.7} />
        {Array.from({ length: Math.floor(W / 0.9) }, (_, i) => (
          <line
            key={`post-${i}`}
            x1={0.45 + i * 0.9}
            y1={D + terraceD - 0.24}
            x2={0.45 + i * 0.9}
            y2={D + terraceD - 0.05}
            stroke={WALL}
            strokeWidth={0.025}
            opacity={0.55}
          />
        ))}
        <text
          x={W / 2}
          y={D + terraceD / 2 + 0.07}
          textAnchor="middle"
          fontSize={0.2}
          fill={MUTED}
          fontWeight={700}
          letterSpacing={0.02}
        >
          {`${label} · ${unit.areaTerrace.toFixed(1).replace(".", ",")} m²`}
        </text>
      </g>,
    );
  } else {
    // facade marker for commercial units (no terrace strip)
    els.push(
      <line key="facade-mark" x1={0} y1={D + 0.14} x2={W} y2={D + 0.14} stroke={COPPER} strokeWidth={0.09} />,
    );
  }

  // -- room fills + partition strokes ----------------------------------------
  for (const room of arch.rooms) {
    for (const [i, r] of room.rects.entries()) {
      els.push(
        <rect
          key={`fill-${room.k}-${i}`}
          x={r.x * s}
          y={r.y * s}
          width={r.w * s}
          height={r.h * s}
          fill={PAPER}
        />,
      );
      els.push(
        <rect
          key={`stroke-${room.k}-${i}`}
          x={r.x * s}
          y={r.y * s}
          width={r.w * s}
          height={r.h * s}
          fill="none"
          stroke={WALL}
          strokeWidth={PARTITION_THICK}
        />,
      );
    }
  }

  // -- load-bearing envelope (thick, drawn over partitions) -------------------
  els.push(
    <rect
      key="envelope"
      x={0}
      y={0}
      width={W}
      height={D}
      fill="none"
      stroke={WALL}
      strokeWidth={ENVELOPE_THICK}
    />,
  );

  // -- doors ------------------------------------------------------------------
  for (const [di, d] of arch.doors.entries()) {
    const thick =
      (d.axis === "h" && (d.wall === 0 || Math.abs(d.wall - arch.D) < 1e-6)) ||
      (d.axis === "v" && (d.wall === 0 || Math.abs(d.wall - arch.W) < 1e-6))
        ? ENVELOPE_THICK
        : PARTITION_THICK;
    const hx = d.axis === "h" ? (d.at - d.w / 2) * s : d.wall * s;
    const hy = d.axis === "h" ? d.wall * s : (d.at - d.w / 2) * s;
    const w = d.w * s;

    // gap in the wall (paper-coloured, covers the stroke)
    els.push(
      d.axis === "h" ? (
        <rect
          key={`door-gap-${di}`}
          x={hx - 0.02}
          y={hy - thick / 2 - 0.02}
          width={w + 0.04}
          height={thick + 0.04}
          fill={PAPER}
        />
      ) : (
        <rect
          key={`door-gap-${di}`}
          x={hx - thick / 2 - 0.02}
          y={hy - 0.02}
          width={thick + 0.04}
          height={w + 0.04}
          fill={PAPER}
        />
      ),
    );

    const leaf = (hingeX: number, hingeY: number, tipX: number, tipY: number, endX: number, endY: number, sweep: number, k: string) => (
      <g key={k} stroke={WALL} strokeWidth={0.035} fill="none" opacity={0.85}>
        <line x1={hingeX} y1={hingeY} x2={tipX} y2={tipY} />
        <path d={`M ${tipX} ${tipY} A ${w} ${w} 0 0 ${sweep} ${endX} ${endY}`} strokeWidth={0.025} opacity={0.6} />
      </g>
    );

    if (d.double) {
      // double leaf: hinges at both ends of the opening, each leaf w/2
      const half = w / 2;
      const sy = d.swing === "up" ? -1 : 1;
      const sx = d.swing === "left" ? -1 : 1;
      if (d.axis === "h") {
        const wy = d.wall * s;
        const x0 = (d.at - d.w / 2) * s;
        const x1 = (d.at + d.w / 2) * s;
        els.push(leaf(x0, wy, x0, wy + sy * half, x0 + half, wy, sy > 0 ? 0 : 1, `door-dl-${di}`));
        els.push(leaf(x1, wy, x1, wy + sy * half, x1 - half, wy, sy > 0 ? 1 : 0, `door-dr-${di}`));
      } else {
        const wx = d.wall * s;
        const y0 = (d.at - d.w / 2) * s;
        const y1 = (d.at + d.w / 2) * s;
        els.push(leaf(wx, y0, wx + sx * half, y0, wx, y0 + half, sx > 0 ? 1 : 0, `door-dt-${di}`));
        els.push(leaf(wx, y1, wx + sx * half, y1, wx, y1 - half, sx > 0 ? 0 : 1, `door-db-${di}`));
      }
    } else if (d.axis === "h") {
      const wy = d.wall * s;
      const x0 = (d.at - d.w / 2) * s;
      if (d.swing === "down") els.push(leaf(x0, wy, x0, wy + w, x0 + w, wy, 0, `door-${di}`));
      else els.push(leaf(x0, wy, x0, wy - w, x0 + w, wy, 1, `door-${di}`));
    } else {
      const wx = d.wall * s;
      const y0 = (d.at - d.w / 2) * s;
      if (d.swing === "right") els.push(leaf(wx, y0, wx + w, y0, wx, y0 + w, 1, `door-${di}`));
      else els.push(leaf(wx, y0, wx - w, y0, wx, y0 + w, 0, `door-${di}`));
    }
  }

  // -- windows -----------------------------------------------------------------
  for (const [wi, win] of arch.windows.entries()) {
    const at = win.at * s;
    const len = win.len * s;
    const wall = win.wall * s;
    const x1 = win.axis === "h" ? at - len / 2 : wall;
    const x2 = win.axis === "h" ? at + len / 2 : wall;
    const y1 = win.axis === "h" ? wall : at - len / 2;
    const y2 = win.axis === "h" ? wall : at + len / 2;
    // gap through the envelope
    els.push(
      win.axis === "h" ? (
        <rect key={`win-gap-${wi}`} x={x1} y={wall - ENVELOPE_THICK / 2 - 0.02} width={len} height={ENVELOPE_THICK + 0.04} fill={PAPER} />
      ) : (
        <rect key={`win-gap-${wi}`} x={wall - ENVELOPE_THICK / 2 - 0.02} y={y1} width={ENVELOPE_THICK + 0.04} height={len} fill={PAPER} />
      ),
    );
    // three glass lines + end ticks
    const offs = [-0.07, 0, 0.07];
    for (const [oi, off] of offs.entries()) {
      els.push(
        win.axis === "h" ? (
          <line key={`win-${wi}-${oi}`} x1={x1} y1={wall + off} x2={x2} y2={wall + off} stroke={GLASS} strokeWidth={0.03} />
        ) : (
          <line key={`win-${wi}-${oi}`} x1={wall + off} y1={y1} x2={wall + off} y2={y2} stroke={GLASS} strokeWidth={0.03} />
        ),
      );
    }
    els.push(
      win.axis === "h" ? (
        <g key={`win-ticks-${wi}`} stroke={GLASS} strokeWidth={0.03}>
          <line x1={x1} y1={wall - 0.1} x2={x1} y2={wall + 0.1} />
          <line x1={x2} y1={wall - 0.1} x2={x2} y2={wall + 0.1} />
        </g>
      ) : (
        <g key={`win-ticks-${wi}`} stroke={GLASS} strokeWidth={0.03}>
          <line x1={wall - 0.1} y1={y1} x2={wall + 0.1} y2={y1} />
          <line x1={wall - 0.1} y1={y2} x2={wall + 0.1} y2={y2} />
        </g>
      ),
    );
  }

  // -- room labels ---------------------------------------------------------------
  for (const room of arch.rooms) {
    const r = room.rects[0];
    const cx = (r.x + r.w / 2) * s;
    const cy = (r.y + r.h / 2) * s;
    const area = room.rects.reduce((a, rect) => a + rect.w * rect.h, 0) * s * s;
    const small = Math.min(r.w, r.h) * s < 1.5;
    const nameSize = small ? 0.15 : 0.2;
    const areaSize = small ? 0.125 : 0.16;
    els.push(
      <g key={`label-${room.k}`} textAnchor="middle">
        <text x={cx} y={cy - 0.06} fontSize={nameSize} fill={WALL} fontWeight={700} letterSpacing={0.025}>
          {t.rooms[ROOM_LABEL_KEY[room.k]].toUpperCase()}
        </text>
        <text x={cx} y={cy + nameSize + 0.12} fontSize={areaSize} fill={MUTED}>
          {`${area.toFixed(1).replace(".", ",")} m²`}
        </text>
      </g>,
    );
  }

  // -- compass rose (rotated by orientation; facade = plan bottom) ----------------
  const bearing = ORIENTATION_BEARING[unit.orientation] ?? 0;
  const roseRot = bearing - 180;
  const rcx = W + 1.7;
  const rcy = -1.4;
  els.push(
    <g key="rose">
      <g transform={`rotate(${roseRot} ${rcx} ${rcy})`}>
        <circle cx={rcx} cy={rcy} r={0.95} fill="none" stroke={WALL} strokeWidth={0.04} opacity={0.8} />
        <polygon
          points={`${rcx},${rcy - 0.82} ${rcx + 0.2},${rcy + 0.12} ${rcx},${rcy - 0.14} ${rcx - 0.2},${rcy + 0.12}`}
          fill={COPPER}
        />
        <line x1={rcx} y1={rcy + 0.35} x2={rcx} y2={rcy + 0.82} stroke={WALL} strokeWidth={0.04} opacity={0.6} />
        <line x1={rcx - 0.82} y1={rcy} x2={rcx - 0.35} y2={rcy} stroke={WALL} strokeWidth={0.04} opacity={0.6} />
        <line x1={rcx + 0.35} y1={rcy} x2={rcx + 0.82} y2={rcy} stroke={WALL} strokeWidth={0.04} opacity={0.6} />
        <text x={rcx} y={rcy - 1.12} textAnchor="middle" fontSize={0.3} fill={WALL} fontWeight={700}>
          N
        </text>
      </g>
      {/* facade chevron: the plan's bottom edge is the facade */}
      <path
        d={`M ${rcx - 0.28} ${rcy + 1.28} L ${rcx} ${rcy + 1.58} L ${rcx + 0.28} ${rcy + 1.28}`}
        fill="none"
        stroke={COPPER}
        strokeWidth={0.07}
      />
    </g>,
  );

  // -- scale bar -------------------------------------------------------------------
  const barLen = W < 7 ? 2 : W < 15 ? 5 : 10;
  const barY = D + terraceD + 1.55;
  const barX = -ML + 0.35;
  els.push(
    <g key="scale" stroke={WALL}>
      <line x1={barX} y1={barY} x2={barX + barLen} y2={barY} strokeWidth={0.06} />
      <line x1={barX} y1={barY - 0.14} x2={barX} y2={barY + 0.14} strokeWidth={0.06} />
      <line x1={barX + barLen / 2} y1={barY - 0.1} x2={barX + barLen / 2} y2={barY + 0.1} strokeWidth={0.04} />
      <line x1={barX + barLen} y1={barY - 0.14} x2={barX + barLen} y2={barY + 0.14} strokeWidth={0.06} />
      <text x={barX + barLen / 2} y={barY - 0.28} textAnchor="middle" fontSize={0.28} fill={MUTED} stroke="none">
        {`${barLen} m`}
      </text>
    </g>,
  );

  // -- caption -------------------------------------------------------------------------
  els.push(
    <text
      key="caption"
      x={W + MR - 0.35}
      y={D + terraceD + 1.65}
      textAnchor="end"
      fontSize={0.3}
      fill={MUTED}
      fontWeight={700}
      letterSpacing={0.03}
    >
      {locale === "sr"
        ? `${unit.id} · ${unit.areaNeto.toFixed(1).replace(".", ",")} m²`
        : `${unit.id} · ${unit.areaNeto.toFixed(1)} m²`}
    </text>,
  );

  return (
    <svg viewBox={viewBox} role="img" aria-label={`${unit.id} — ${t.pdf.title}`} className="w-full h-auto">
      {els}
    </svg>
  );
}