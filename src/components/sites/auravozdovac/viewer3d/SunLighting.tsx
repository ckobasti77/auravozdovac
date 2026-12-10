"use client";

/**
 * SunLighting — a real, self-contained Belgrade sun and sky for the Aura viewer.
 *
 * No sun API is ever called: azimuth/elevation come from suncalc (pure
 * computation, see lib/aura3d/sun.ts) and are rotated into the SCENE frame.
 *
 * What it renders:
 *  - one shadow-casting DirectionalLight parked up-sun of the building,
 *  - a physical-looking sky dome (zenith → horizon gradient, forward-scattering
 *    glow around the sun, soft drifting clouds, sun disc) that follows the
 *    camera; its horizon is exactly the fog colour, so the 500 m OSM model and
 *    the 1 km ground disc dissolve into the haze instead of ending on a plate,
 *  - linear fog in the horizon colour,
 *  - the sky prefiltered by PMREM as scene.environment (sky light in the
 *    shadows + glass reflections), rebuilt only when the sun moves noticeably,
 *  - a faint hemisphere light for the residual ground bounce.
 *
 * Every change of season or time is eased (exponential damping in useFrame):
 * the sun direction, colours, intensities, fog and sky all glide to the new
 * state, so switching Proleće 09:15 → Leto 17:30 → Zima is a smooth sweep, not
 * a cut. Fog and background are attached declaratively and restored by R3F on
 * unmount. Shadow-camera bounds are applied imperatively and
 * `updateProjectionMatrix()` is called by hand — R3F's shadow-camera-* props
 * do NOT trigger it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  getSunState,
  getAtmosphere,
  lateDayWarmth,
  SUN_DEFAULTS,
  type SeasonPreset,
} from "@/lib/aura3d/sun";
import { createSkyEnv, type SkyEnv } from "@/lib/aura3d/glass-env";
import { markShadowsDirty } from "@/lib/aura3d/shadows";
import { getAuraBuildingCenter, trueDirToScene } from "@/lib/aura3d/site-config";

/** How far up-sun the directional light (and its shadow camera) sits. */
const LIGHT_DISTANCE = 260;
/** Shadow-camera depth clip near plane. */
const SHADOW_NEAR = 40;
/** Sky dome radius — inside the camera far plane (4000). */
const SKY_RADIUS = 2400;
/** Damping rate of the season / time transition (1/s). */
const EASE_RATE = 3.2;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uSunVisible;
uniform float uCloudShade;
uniform float uTime;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = max(h, 0.0);
  float t = pow(smoothstep(0.0, 0.62, up), 0.72);
  vec3 col = mix(uHorizon, uZenith, t);

  float mu = max(dot(d, uSunDir), 0.0);
  // Forward scattering: a wide warm halo plus a tighter aureole around the sun.
  col += uSunColor * (0.16 * pow(mu, 5.0) + 0.42 * pow(mu, 42.0)) * uSunVisible * (1.0 - 0.55 * t);

  // Soft cumulus layer, faded out toward the horizon haze.
  vec2 uv = d.xz / (up + 0.14) * 1.25 + vec2(uTime * 0.006, uTime * 0.002);
  float n = fbm(uv);
  float cover = smoothstep(0.5, 0.78, n) * smoothstep(0.015, 0.22, up);
  vec3 cloud = mix(uHorizon, vec3(1.0), 0.6) * uCloudShade * (0.92 + 0.3 * pow(mu, 3.0));
  col = mix(col, cloud, cover * 0.62);

  // Sun disc.
  col += uSunColor * smoothstep(0.99955, 0.99985, dot(d, uSunDir)) * 5.0 * uSunVisible;

  // Below the horizon: exactly the fog colour, so fogged ground meets the sky seamlessly.
  col = mix(col, uHorizon, smoothstep(0.0, -0.015, h));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

interface LiveAtmo {
  dir: THREE.Vector3;
  sky: THREE.Color;
  fog: THREE.Color;
  sun: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  sunI: number;
  hemiI: number;
  fogNear: number;
  fogFar: number;
  envI: number;
  elevation: number;
  warmth: number;
}

function targetAtmo(season: SeasonPreset, time: number): LiveAtmo {
  const sun = getSunState(season, time);
  const warmth = lateDayWarmth(time, sun.elevationDeg);
  const atmo = getAtmosphere(sun.elevationDeg, warmth);
  const [sdx, sdz] = trueDirToScene(sun.direction[0], sun.direction[2]);
  return {
    dir: new THREE.Vector3(sdx, sun.direction[1], sdz).normalize(),
    sky: new THREE.Color(atmo.sky),
    fog: new THREE.Color(atmo.fog),
    sun: new THREE.Color(atmo.sunColor),
    hemiSky: new THREE.Color(atmo.hemiSky),
    hemiGround: new THREE.Color(atmo.hemiGround),
    sunI: atmo.sunIntensity,
    hemiI: atmo.hemiIntensity,
    fogNear: atmo.fogNear,
    fogFar: atmo.fogFar,
    envI: atmo.envIntensity,
    elevation: sun.elevationDeg,
    warmth,
  };
}

function cloneAtmo(a: LiveAtmo): LiveAtmo {
  return {
    ...a,
    dir: a.dir.clone(),
    sky: a.sky.clone(),
    fog: a.fog.clone(),
    sun: a.sun.clone(),
    hemiSky: a.hemiSky.clone(),
    hemiGround: a.hemiGround.clone(),
  };
}

const toHex = (c: THREE.Color) => `#${c.getHexString()}`;

export default function SunLighting({
  season = SUN_DEFAULTS.season,
  time = SUN_DEFAULTS.time,
  shadowExtent = 130,
}: {
  season?: SeasonPreset;
  time?: number;
  shadowExtent?: number;
}) {
  const lightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const fogRef = useRef<THREE.Fog | null>(null);
  const bgRef = useRef<THREE.Color | null>(null);
  const skyMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const skyMeshRef = useRef<THREE.Mesh | null>(null);
  const live = useRef<LiveAtmo | null>(null);
  const env = useRef<{ key: string; env: SkyEnv } | null>(null);
  const get = useThree((s) => s.get);

  const target = useMemo(() => targetAtmo(season, time), [season, time]);
  const center = useMemo(() => getAuraBuildingCenter(), []);
  // Mount-time values for the declarative fog/background/sky (then driven per frame).
  const [initial] = useState(() => targetAtmo(season, time));

  // The shadow look-at target: a plain Object3D at the building centre. It is not
  // added to the scene, so its world matrix is refreshed by hand.
  const lightTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(center.x, center.y, center.z);
    o.updateMatrixWorld();
    return o;
  }, [center]);

  const skyGeometry = useMemo(() => new THREE.SphereGeometry(SKY_RADIUS, 48, 24), []);
  const skyUniforms = useMemo(
    () => ({
      uZenith: { value: initial.sky.clone() },
      uHorizon: { value: initial.fog.clone() },
      uSunColor: { value: initial.sun.clone() },
      uSunDir: { value: initial.dir.clone() },
      uSunVisible: { value: 1 },
      uCloudShade: { value: 1 },
      uTime: { value: 0 },
    }),
    [initial],
  );

  useEffect(() => () => skyGeometry.dispose(), [skyGeometry]);

  // Shadow-camera configuration (bounds + map size + softening).
  useEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    const cam = light.shadow.camera;
    cam.left = -shadowExtent;
    cam.right = shadowExtent;
    cam.top = shadowExtent;
    cam.bottom = -shadowExtent;
    cam.near = SHADOW_NEAR;
    cam.far = LIGHT_DISTANCE + shadowExtent + 80;
    cam.updateProjectionMatrix();
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 3;
    light.shadow.bias = -0.00015;
    light.shadow.normalBias = 0.04;
    light.target = lightTarget;
  }, [shadowExtent, lightTarget]);

  // Release the environment on unmount.
  useEffect(
    () => () => {
      const state = get();
      if (env.current) {
        if (state.scene.environment === env.current.env.texture) state.scene.environment = null;
        env.current.env.dispose();
        env.current = null;
      }
    },
    [get],
  );

  useFrame((state, delta) => {
    // --- ease the live atmosphere toward the target ---
    if (!live.current) live.current = cloneAtmo(target);
    const a = live.current;
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * EASE_RATE);
    a.dir.lerp(target.dir, k).normalize();
    a.sky.lerp(target.sky, k);
    a.fog.lerp(target.fog, k);
    a.sun.lerp(target.sun, k);
    a.hemiSky.lerp(target.hemiSky, k);
    a.hemiGround.lerp(target.hemiGround, k);
    a.sunI += (target.sunI - a.sunI) * k;
    a.hemiI += (target.hemiI - a.hemiI) * k;
    a.fogNear += (target.fogNear - a.fogNear) * k;
    a.fogFar += (target.fogFar - a.fogFar) * k;
    a.envI += (target.envI - a.envI) * k;
    a.elevation += (target.elevation - a.elevation) * k;
    a.warmth += (target.warmth - a.warmth) * k;

    // --- sun ---
    const light = lightRef.current;
    if (light) {
      const nx = center.x + a.dir.x * LIGHT_DISTANCE;
      const ny = center.y + a.dir.y * LIGHT_DISTANCE;
      const nz = center.z + a.dir.z * LIGHT_DISTANCE;
      // Static scene: the shadow map is re-rendered only while the sun moves.
      if (Math.abs(light.position.x - nx) + Math.abs(light.position.y - ny) + Math.abs(light.position.z - nz) > 1e-3) {
        markShadowsDirty(state.gl);
      }
      light.position.set(nx, ny, nz);
      light.color.copy(a.sun);
      // Fade the direct sun out smoothly as it sets.
      light.intensity = a.sunI * THREE.MathUtils.smoothstep(a.dir.y, -0.03, 0.04);
    }
    const hemi = hemiRef.current;
    if (hemi) {
      hemi.color.copy(a.hemiSky);
      hemi.groundColor.copy(a.hemiGround);
      hemi.intensity = a.hemiI;
    }

    // --- atmosphere ---
    if (fogRef.current) {
      fogRef.current.color.copy(a.fog);
      fogRef.current.near = a.fogNear;
      fogRef.current.far = a.fogFar;
    }
    if (bgRef.current) bgRef.current.copy(a.fog);
    const mat = skyMatRef.current;
    if (mat) {
      mat.uniforms.uZenith.value.copy(a.sky);
      mat.uniforms.uHorizon.value.copy(a.fog);
      mat.uniforms.uSunColor.value.copy(a.sun);
      mat.uniforms.uSunDir.value.copy(a.dir);
      mat.uniforms.uSunVisible.value = THREE.MathUtils.smoothstep(a.dir.y, -0.05, 0.03);
      mat.uniforms.uCloudShade.value = THREE.MathUtils.clamp(0.35 + a.dir.y * 2.2, 0.35, 1);
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
    skyMeshRef.current?.position.copy(state.camera.position);

    // --- image-based light: rebuild the sky PMREM only on a noticeable change ---
    const azimuth = Math.atan2(a.dir.x, a.dir.z) * THREE.MathUtils.RAD2DEG;
    const key = `${Math.round(a.elevation / 2.5)}|${Math.round(a.warmth * 4)}|${Math.round(azimuth / 12)}`;
    if (!env.current || env.current.key !== key) {
      const next = createSkyEnv(
        state.gl,
        {
          sky: toHex(a.sky),
          fog: toHex(a.fog),
          sunColor: toHex(a.sun),
          sunIntensity: a.sunI,
          hemiSky: toHex(a.hemiSky),
          hemiGround: toHex(a.hemiGround),
          hemiIntensity: a.hemiI,
          fogNear: a.fogNear,
          fogFar: a.fogFar,
          envIntensity: a.envI,
        },
        a.dir,
      );
      env.current?.env.dispose();
      env.current = { key, env: next };
    }
    if (state.scene.environment !== env.current.env.texture) {
      state.scene.environment = env.current.env.texture;
    }
    state.scene.environmentIntensity = a.envI;
  });

  return (
    <>
      {/* Atmosphere — declarative; R3F restores the scene's prior fog/background on unmount. */}
      <fog ref={fogRef} attach="fog" args={[initial.fog, initial.fogNear, initial.fogFar]} />
      <color ref={bgRef} attach="background" args={[initial.fog]} />
      <mesh ref={skyMeshRef} geometry={skyGeometry} renderOrder={-1000} frustumCulled={false} raycast={() => {}}>
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <directionalLight ref={lightRef} castShadow />
      <hemisphereLight ref={hemiRef} />
    </>
  );
}
