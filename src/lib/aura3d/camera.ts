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
  return {
    pos: modelLocalToWorld(blenderToContext(unit.terraceCameraPos)),
    target: modelLocalToWorld(blenderToContext(unit.terraceCameraTarget)),
  };
}

/** Street-facade outward direction in the scene frame (the GLB's native +Z). */
export function getFacadeNormal(): [number, number, number] {
  return [0, 0, 1];
}

/**
 * Fixed camera presets framing the building from the street facade
 * (Gostivarska, real bearing ≈ 66° ENE), the rear courtyard and above. Targets are the building centroid.
 */
export function getCameraPresets(): Record<CameraPresetId, CameraGoal> {
  const c = getAuraBuildingCenter();
  const [nx, , nz] = getFacadeNormal();
  const target: Vec3 = [c.x, c.y, c.z];
  return {
    street: {
      pos: [c.x + nx * 62, c.y + 24, c.z + nz * 62],
      target,
    },
    courtyard: {
      pos: [c.x - nx * 56, c.y + 18, c.z - nz * 56],
      target,
    },
    bird: {
      pos: [c.x + 20, 72, c.z + 26],
      target,
    },
  };
}

/** Focus target for a floor: building centroid at that floor's eye level. */
export function getFloorFocusTarget(floor: number): Vec3 {
  const c = getAuraBuildingCenter();
  const z = FLOOR_ELEVATIONS[Math.max(0, Math.min(FLOOR_ELEVATIONS.length - 1, floor))];
  return [c.x, z + FOCUS_EYE_HEIGHT, c.z];
}