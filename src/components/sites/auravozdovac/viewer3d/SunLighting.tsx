"use client";

/**
 * SunLighting — a real, self-contained Belgrade sun for the Aura Voždovac viewer.
 *
 * No sun API is ever called: the sun's azimuth/elevation come from suncalc (pure
 * computation, see lib/aura3d/sun.ts), converted to a direction in the context
 * frame (+X east, +Y up, −Z north). A single shadow-casting DirectionalLight is
 * parked `LIGHT_DISTANCE` units up-sun from the building centre and aimed at it;
 * the sky colour, fog and hemisphere fill are interpolated from an
 * elevation-keyed atmosphere palette, so dragging the season/time controls walks
 * the scene from night through a golden winter morning to a high summer sun.
 *
 * Fog and background are attached declaratively (<fog attach="fog">,
 * <color attach="background">): R3F re-instantiates them when the atmosphere
 * changes and restores whatever the scene had before on unmount — no manual
 * save/restore, no scene mutation. Shadow-camera bounds are applied imperatively
 * and `updateProjectionMatrix()` is called by hand — R3F's shadow-camera-* props
 * do NOT trigger it, and LightShadow.updateMatrices never does either.
 */
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getSunState, getAtmosphere, SUN_DEFAULTS, type SeasonPreset } from "@/lib/aura3d/sun";
import { getAuraBuildingCenter, trueDirToScene } from "@/lib/aura3d/site-config";

/** How far up-sun the directional light (and its shadow camera) sits. */
const LIGHT_DISTANCE = 260;
/** Shadow-camera depth clip near plane. */
const SHADOW_NEAR = 40;

export default function SunLighting({
  season = SUN_DEFAULTS.season,
  time = SUN_DEFAULTS.time,
  shadowExtent = 150,
}: {
  season?: SeasonPreset;
  time?: number;
  shadowExtent?: number;
}) {
  const lightRef = useRef<THREE.DirectionalLight | null>(null);

  const sun = useMemo(() => getSunState(season, time), [season, time]);
  const atmo = useMemo(() => getAtmosphere(sun.elevationDeg), [sun.elevationDeg]);
  const center = useMemo(() => getAuraBuildingCenter(), []);

  // The shadow look-at target: a plain Object3D at the building centre. It is not
  // added to the scene, so its world matrix is refreshed by hand (the shadow code
  // reads light.target.matrixWorld directly).
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(center.x, center.y, center.z);
    o.updateMatrixWorld();
    return o;
  }, [center]);

  // Shadow-camera configuration (bounds + map size + softening), applied once per
  // extent change. updateProjectionMatrix() is mandatory after changing bounds.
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
    light.shadow.radius = 3.5;
    light.shadow.bias = -0.0002;
    light.shadow.normalBias = 0.05;
    light.target = target;
  }, [shadowExtent, target]);

  // suncalc's direction is in the TRUE frame (−Z = north); the scene is the
  // GLB frame, so rotate it by −buildingRotationDeg (see site-config.ts).
  const [sdx, sdz] = trueDirToScene(sun.direction[0], sun.direction[2]);
  const lightPos: [number, number, number] = [
    center.x + sdx * LIGHT_DISTANCE,
    center.y + sun.direction[1] * LIGHT_DISTANCE,
    center.z + sdz * LIGHT_DISTANCE,
  ];

  return (
    <>
      {/* Atmosphere — declarative; R3F restores the scene's prior fog/background on unmount. */}
      <fog attach="fog" args={[atmo.fog, atmo.fogNear, atmo.fogFar]} />
      <color attach="background" args={[atmo.sky]} />
      <directionalLight
        ref={lightRef}
        position={lightPos}
        color={atmo.sunColor}
        intensity={atmo.sunIntensity}
        castShadow
      />
      <hemisphereLight color={atmo.hemiSky} groundColor={atmo.hemiGround} intensity={atmo.hemiIntensity} />
    </>
  );
}