/**
 * shadows.ts — on-demand shadow maps for the Aura viewer.
 *
 * Everything that casts a shadow (the building, the OSM context, the show
 * flat) is static and the sun's shadow camera is anchored on the building, so
 * the shadow map only changes when the sun moves or shadow casters appear /
 * get clipped. The renderer runs with shadowMap.autoUpdate = false and the
 * pieces that change it call markShadowsDirty(): the shadow pass (one extra
 * draw per caster) is skipped on every other frame.
 */
import type * as THREE from "three";

export function enableOnDemandShadows(gl: THREE.WebGLRenderer): void {
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
}

export function markShadowsDirty(gl: THREE.WebGLRenderer): void {
  gl.shadowMap.needsUpdate = true;
}
