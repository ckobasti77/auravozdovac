/**
 * glass-env.ts — a small procedural sky used only as the reflection source of
 * the Aura building's glass (MAT_Glass_* in aura-vozdovac.glb).
 *
 * The viewer has no scene.environment on purpose: the sun and hemisphere lights
 * are tuned for the OSM context and the show flat. Glass without an environment
 * has nothing to mirror and renders as flat dark panes, so this builds a
 * gradient sky with soft clouds from the same atmosphere palette the scene
 * already uses and prefilters it into an env map. Nothing is downloaded.
 */
import * as THREE from "three";
import type { Atmosphere } from "./sun";

export interface GlassEnv {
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

export function createGlassEnv(renderer: THREE.WebGLRenderer, atmo: Atmosphere): GlassEnv {
  const zenith = new THREE.Color(atmo.sky);
  const horizon = new THREE.Color(atmo.fog);
  const ground = new THREE.Color(atmo.hemiGround);
  const cloud = horizon.clone().lerp(new THREE.Color(0xffffff), 0.35);

  const geometry = new THREE.SphereGeometry(10, 96, 64);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 10;
    const y = pos.getY(i) / 10;
    const z = pos.getZ(i) / 10;
    if (y >= 0) {
      c.copy(horizon).lerp(zenith, smoothstep(0, 0.45, y));
      c.lerp(cloud, 0.75 * cloudCover(x, y, z) * smoothstep(0.02, 0.2, y));
    } else {
      c.copy(horizon).lerp(ground, smoothstep(0, 0.12, -y));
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
