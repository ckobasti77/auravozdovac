/**
 * glass-env.ts — the procedural sky used as the viewer's image-based light.
 *
 * Builds a gradient sky (zenith → horizon haze → warm ground bounce) with soft
 * clouds and a sun glow from the same atmosphere palette the sky dome and fog
 * use, and prefilters it with PMREM. The result is assigned to
 * scene.environment (sky light that fills shadows, so travertine and oak read
 * as real materials instead of black voids) and to the MAT_Glass_* materials of
 * aura-vozdovac.glb as their reflection source. Nothing is downloaded.
 */
import * as THREE from "three";
import type { Atmosphere } from "./sun";

export interface SkyEnv {
  texture: THREE.Texture;
  dispose: () => void;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Cheap, seam-free cloud cover for a direction: a few incommensurate sine octaves. */
function cloudCover(x: number, y: number, z: number): number {
  const u = x / (y + 0.22);
  const v = z / (y + 0.22);
  const n =
    Math.sin(u * 1.7 + 1.3 * Math.sin(v * 1.1)) +
    0.6 * Math.sin(v * 3.1 + 1.7 * Math.sin(u * 2.3 + 0.6)) +
    0.35 * Math.sin(u * 6.3 - v * 5.2 + 2.1);
  return smoothstep(0.1, 1.3, n);
}

/**
 * @param sunDir unit direction toward the sun in the SCENE frame (y up) —
 *   adds the bright forward-scattering glow glass and lacquer pick up.
 */
export function createSkyEnv(
  renderer: THREE.WebGLRenderer,
  atmo: Atmosphere,
  sunDir?: THREE.Vector3,
): SkyEnv {
  const zenith = new THREE.Color(atmo.sky);
  const horizon = new THREE.Color(atmo.fog);
  // Ground bounce: warm paving / grass under the horizon haze.
  const ground = new THREE.Color(atmo.hemiGround).lerp(horizon, 0.35);
  const cloud = horizon.clone().lerp(new THREE.Color(0xffffff), 0.45);
  const sunCol = new THREE.Color(atmo.sunColor);
  const sun = sunDir && sunDir.y > -0.1 ? sunDir.clone().normalize() : null;

  const geometry = new THREE.SphereGeometry(10, 96, 64);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const tmp = new THREE.Color();
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).divideScalar(10);
    const { x, y, z } = d;
    if (y >= 0) {
      c.copy(horizon).lerp(zenith, Math.pow(smoothstep(0, 0.6, y), 0.8));
      c.lerp(cloud, 0.6 * cloudCover(x, y, z) * smoothstep(0.03, 0.25, y));
      if (sun) {
        const mu = Math.max(0, d.dot(sun));
        c.add(tmp.copy(sunCol).multiplyScalar(0.55 * Math.pow(mu, 10) + 2.5 * Math.pow(mu, 180)));
      }
    } else {
      c.copy(horizon).lerp(ground, smoothstep(0, 0.18, -y));
    }
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false });
  const sky = new THREE.Scene();
  sky.add(new THREE.Mesh(geometry, material));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(sky, 0, 0.1, 50);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();

  return { texture: target.texture, dispose: () => target.dispose() };
}
