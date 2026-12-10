/**
 * camera.ts — camera presets and coordinate transforms for the Aura viewer.
 *
 * Everything here is in the SCENE frame (see site-config.ts): the Aura GLB is
 * mounted unrotated at the origin, its street facade faces +Z, and the true-north
 * context (trosarina-context.json) is rendered around it through the inverse
 * transform. `terraceCameraPos/Target` in aura-units.json are Blender world
 * coordinates (+Z up) in the GLB's local frame, so they only need re-axing.
 */
import { getAuraBuildingCenter } from "./site-config";
import type { AuraUnit, Vec3 } from "@/types/aura-units";

/**
 * Finished floor levels (FFL) per floor index, metres — docs/3d/aura-building-spec.json
 * → levels.slabs (STRICT FLAT-SLAB RULE): PR 0, F1 4.00, F2 7.05, F3 10.10,
 * F4 13.15, F5 16.20, F6 19.25, F7 22.35.
 */
export const FLOOR_ELEVATIONS: readonly number[] = [0, 4.0, 7.05, 10.1, 13.15, 16.2, 19.25, 22.35];

/** Eye height inside a floor used as the camera focus target. */
export const FOCUS_EYE_HEIGHT = 1.6;

export type CameraPresetId = "street" | "courtyard" | "bird";

export interface CameraGoal {
  pos: Vec3;
  target: Vec3;
}

/**
 * Blender (+Z up) → context frame (+Y up): (x, y, z)_blender → (x, z, −y)_context.
 */
export function blenderToContext(v: Vec3): Vec3 {
  return [v[0], v[2], -v[1]];
}

/**
 * GLB-local coordinates → scene coordinates. The GLB is mounted unrotated at
 * the scene origin, so this is the identity (kept as the single hook should the
 * mount ever change).
 */
export function modelLocalToWorld(local: Vec3): Vec3 {
  return [local[0], local[1], local[2]];
}

/**
 * "Pogled sa terase" camera goal for a unit, in world coordinates.
 * null for units without a terrace camera (commercial).
 */
export function getTerraceCameraGoal(unit: AuraUnit): CameraGoal | null {
  if (!unit.terraceCameraPos || !unit.terraceCameraTarget) return null;
  const pos = modelLocalToWorld(blenderToContext(unit.terraceCameraPos));
  const target = modelLocalToWorld(blenderToContext(unit.terraceCameraTarget));
  // The baked eye stands mid-loggia looking level, which crops the loggia out
  // of frame. Step back toward the glazing and tilt slightly down so the
  // balustrade and slab edge frame the view over the street, like a photo
  // taken from the door.
  const dx = target[0] - pos[0];
  const dz = target[2] - pos[2];
  const len = Math.hypot(dx, dz) || 1;
  const eye: Vec3 = [pos[0] - (dx / len) * TERRACE_STEP_BACK, pos[1], pos[2] - (dz / len) * TERRACE_STEP_BACK];
  // The orbit target sits just in front of the eye, so dragging turns the
  // view in place instead of swinging the camera out of the loggia.
  const r = TERRACE_PIVOT;
  return {
    pos: eye,
    target: [
      eye[0] + (dx / len) * r * Math.cos(TERRACE_TILT),
      eye[1] - Math.sin(TERRACE_TILT) * r,
      eye[2] + (dz / len) * r * Math.cos(TERRACE_TILT),
    ],
  };
}

/** "Pogled sa terase": step back toward the glazing (m) and look-down tilt (rad). */
const TERRACE_STEP_BACK = 0.55;
const TERRACE_TILT = 0.11;
/** Orbit pivot distance in terrace mode (m) — tiny, so orbiting ≈ looking around. */
export const TERRACE_PIVOT = 0.3;

/** Street-facade outward direction in the scene frame (the GLB's native +Z). */
export function getFacadeNormal(): [number, number, number] {
  return [0, 0, 1];
}

/**
 * Fixed camera presets (scene frame; the street facade faces +Z toward
 * Gostivarska, real bearing ≈ 66° ENE). Tuned in browser QA against the OSM
 * context so no neighbour hides the parts each preset is about:
 *  - street:    elevated 3/4 view over Gostivarska — facade, oak-clad wing and
 *               the roofline pergola read together (the default hero frame),
 *  - courtyard: high over the rear block so the neighbour south-west of the
 *               parcel no longer covers the lower floors and the courtyard
 *               (paving, blossom trees, pergola) is fully in view,
 *  - bird:      a high 3/4 plan view of the block and its streets.
 */
export function getCameraPresets(aspect = 1.6): Record<CameraPresetId, CameraGoal> {
  const c = getAuraBuildingCenter();
  const f = framingScale(aspect);
  const scale = (g: CameraGoal): CameraGoal => ({
    target: g.target,
    pos: [
      g.target[0] + (g.pos[0] - g.target[0]) * f,
      g.target[1] + (g.pos[1] - g.target[1]) * f,
      g.target[2] + (g.pos[2] - g.target[2]) * f,
    ],
  });
  const presets: Record<CameraPresetId, CameraGoal> = {
    street: {
      pos: [c.x + 55, 50, c.z + 78],
      target: [c.x, 8.5, c.z],
    },
    courtyard: {
      pos: [c.x + 11, 62, c.z - 60],
      target: [17.1, 6, -14],
    },
    bird: {
      pos: [c.x + 34, 112, c.z + 62],
      target: [c.x, 4, c.z - 2],
    },
  };
  return { street: scale(presets.street), courtyard: scale(presets.courtyard), bird: scale(presets.bird) };
}

/**
 * Distance multiplier for narrow (portrait) canvases: the presets are tuned
 * for a ~16:10 desktop canvas; on a phone the horizontal field of view
 * shrinks, so the camera steps back until the 43 m facade fits again.
 */
export function framingScale(aspect: number): number {
  return aspect >= 1 ? 1 : Math.min(1.75, 1 + (1 - aspect) * 1.45);
}

/** Focus target for a floor: building centroid at that floor's eye level. */
export function getFloorFocusTarget(floor: number): Vec3 {
  const c = getAuraBuildingCenter();
  const z = FLOOR_ELEVATIONS[Math.max(0, Math.min(FLOOR_ELEVATIONS.length - 1, floor))];
  return [c.x, z + FOCUS_EYE_HEIGHT, c.z];
}