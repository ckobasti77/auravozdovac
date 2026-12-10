"use client";

/**
 * AuraBuildingScene — the native interactive 3D viewer for Aura Voždovac.
 *
 * - Loads public/sites/auravozdovac/models/aura-vozdovac.glb through drei's
 *   useGLTF (Draco + meshopt enabled by default; the GLB uses KHR_draco).
 * - Every UNIT_F* / COMM_PR_* hitbox mesh is mapped to its aura-units.json
 *   record and replaced visually by a raycastable proxy box (the original
 *   shared MAT_Unit_Hitbox material is hidden once, the proxies carry the
 *   per-unit visual state):
 *     default            → subtly transparent copper
 *     availability colors→ available = warm emerald, reserved = amber, sold = dark grey
 *     hover / selected   → strong copper #C8956C glow (selected pulses)
 *     filtered out       → dimmed to near-invisible; matches glow on the building
 *     floor focus        → all units of that floor highlighted, others dimmed
 * - CameraRig animates camera + OrbitControls target toward focus requests
 *   (unit / floor / preset / terrace / orbit). Unit focus preserves the user's
 *   current viewing azimuth — it never fights manual rotation. Any user
 *   interaction ("start" event) cancels an in-flight animation.
 * - "Pogled sa terase" flies the camera to the unit's terraceCameraPos/Target
 *   (Blender +Z-up → scene Y-up, see lib/aura3d/camera.ts) and lets the buyer
 *   orbit ~180° over Gostivarska, Vojvode Stepe and the sun.
 * - The GLB is the scene frame (mounted unrotated at the origin). The OSM
 *   context around Gostivarska 32 is rendered through the inverse site
 *   transform and the sun direction is rotated into the same frame (see
 *   lib/aura3d/site-config.ts), so both render correctly around the model; Faza 2/3 volumes toggle from the bottom bar.
 */
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit } from "@/types/aura-units";
import { getAtmosphere, getSunState, type SeasonPreset } from "@/lib/aura3d/sun";
import { createGlassEnv } from "@/lib/aura3d/glass-env";
import { getAuraBuildingCenter, SHOWFLAT_UNIT_ID } from "@/lib/aura3d/site-config";
import {
  getCameraPresets,
  getFloorFocusTarget,
  getTerraceCameraGoal,
  type CameraPresetId,
} from "@/lib/aura3d/camera";
import { aura3dText, formatArea } from "@/lib/aura3d/i18n";
import SunLighting from "./SunLighting";
import TrosarinaContext from "./TrosarinaContext";
import ShowFlatMode, { type ShowFlatApi, type ShowFlatRoom } from "./ShowFlatMode";

const GLB_URL = "/sites/auravozdovac/models/aura-vozdovac.glb";

/** Glass in the GLB (windows, storefronts, balustrades) — the only materials that get an env map. */
const GLASS_MATERIAL = /^MAT_Glass_/;
const GLASS_ENV_INTENSITY = 2.2;

/** Raycast stand-in for unit markers that must ignore the pointer. */
const NO_RAYCAST: THREE.Mesh["raycast"] = () => {};

/** Visual state colors (Aura palette). */
const COPPER = "#C8956C";
const DIM = "#5a6663";
const STATUS_AVAILABLE = "#2fae7d";
const STATUS_RESERVED = "#d9a13b";
const STATUS_SOLD = "#4b4b52";

export type FocusRequest =
  | { kind: "unit"; id: string; key: number }
  | { kind: "floor"; floor: number; key: number }
  | { kind: "preset"; preset: CameraPresetId; key: number }
  | { kind: "terrace"; id: string; key: number }
  | { kind: "orbit"; key: number };

export interface AuraBuildingSceneProps {
  locale: Locale;
  units: AuraUnit[];
  /** Ids of units matching the active filters. */
  matchedIds: Set<string>;
  /** True when any filter constrains the list (drives the "matches glow" state). */
  filterActive: boolean;
  floorFocus: number | null;
  selectedId: string | null;
  hoveredId: string | null;
  availabilityColors: boolean;
  season: SeasonPreset;
  /** Belgrade wall-clock hour, 7–20. */
  time: number;
  faza2: boolean;
  faza3: boolean;
  terraceMode: boolean;
  focusRequest: FocusRequest | null;
  onHoverUnit: (id: string | null) => void;
  onSelectUnit: (id: string) => void;
  showFlatActive: boolean;
  onEnterShowFlat: () => void;
  onExitShowFlat: () => void;
}

interface UnitVisual {
  center: THREE.Vector3;
  size: THREE.Vector3;
}

// ---------------------------------------------------------------------------
// Scene content (inside Suspense — the GLB has loaded here)
// ---------------------------------------------------------------------------

function BuildingContent({
  locale,
  units,
  matchedIds,
  filterActive,
  floorFocus,
  selectedId,
  hoveredId,
  availabilityColors,
  terraceMode,
  focusRequest,
  showFlatActive,
  onEnterShowFlat,
  onHoverUnit,
  onSelectUnit,
  onReady,
  onShowFlatApi,
}: Omit<AuraBuildingSceneProps, "season" | "time" | "faza2" | "faza3" | "onExitShowFlat"> & {
  onReady: () => void;
  onShowFlatApi: (api: ShowFlatApi) => void;
}) {
  const gltf = useGLTF(GLB_URL);
  const t = aura3dText(locale);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const buildingCenter = useMemo(() => {
    const c = getAuraBuildingCenter();
    return new THREE.Vector3(c.x, c.y, c.z);
  }, []);

  // World-space bounds of every hitbox mesh (UNIT_F*, COMM_PR_*), keyed by mesh
  // name. Computed once from the cached GLB scene graph.
  const visuals = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const map = new Map<string, UnitVisual>();
    gltf.scene.traverse((o) => {
      if (!o.name || !/^UNIT_|^COMM_/.test(o.name)) return;
      box.setFromObject(o as THREE.Mesh);
      map.set(o.name, {
        center: box.getCenter(new THREE.Vector3()),
        size: box.getSize(new THREE.Vector3()),
      });
    });
    return map;
  }, [gltf]);

  // A-504 show flat: anchor (unit centre + finished-floor level) and a facade
  // badge position, both derived from the real hitbox bounds in the GLB.
  const showFlatUnit = useMemo(
    () => units.find((u) => u.id === SHOWFLAT_UNIT_ID) ?? null,
    [units],
  );
  const showFlatAnchor = useMemo(() => {
    if (!showFlatUnit) return null;
    const v = visuals.get(showFlatUnit.meshName);
    if (!v) return null;
    return { x: v.center.x, z: v.center.z, floorY: v.center.y - v.size.y / 2 };
  }, [showFlatUnit, visuals]);
  const showFlatBadgePos = useMemo(() => {
    if (!showFlatUnit) return null;
    const v = visuals.get(showFlatUnit.meshName);
    if (!v) return null;
    return new THREE.Vector3(v.center.x, v.center.y, v.center.z + v.size.z / 2 + 0.3);
  }, [showFlatUnit, visuals]);

  // One material + one box geometry per unit (proxies replace the shared
  // hitbox material visually; raycasting only ever tests the proxies).
  const materials = useMemo(() => {
    const m = new Map<string, THREE.MeshStandardMaterial>();
    for (const u of units) {
      m.set(
        u.id,
        new THREE.MeshStandardMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          roughness: 0.45,
          metalness: 0,
        }),
      );
    }
    return m;
  }, [units]);

  const geometries = useMemo(() => {
    const g = new Map<string, THREE.BoxGeometry>();
    for (const u of units) {
      const v = visuals.get(u.meshName);
      if (!v) continue;
      g.set(u.id, new THREE.BoxGeometry(v.size.x, v.size.y, v.size.z));
    }
    return g;
  }, [units, visuals]);

  useEffect(
    () => () => {
      materials.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
    },
    [materials, geometries],
  );

  // Cast/receive shadows on the building; hide the original hitbox meshes so
  // only the per-unit proxy boxes render (the proxies carry the visual state).
  // Mutating through the traverse-local `mesh` keeps the React Compiler happy.
  useEffect(() => {
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (o.name.startsWith("UNIT_") || o.name.startsWith("COMM_")) {
        mesh.visible = false;
      }
    });
  }, [gltf]);

  // Apply the per-unit visual state.
  useEffect(() => {
    for (const u of units) {
      const mat = materials.get(u.id);
      if (!mat) continue;
      const matched = matchedIds.has(u.id);
      const isSelected = u.id === selectedId;
      const isHovered = u.id === hoveredId;
      let color = COPPER;
      let opacity = 0.14;
      let emissive = 0.05;

      if (!matched) {
        color = DIM;
        opacity = 0.05;
        emissive = 0;
      } else if (isSelected || isHovered) {
        color = COPPER;
        opacity = 0.92;
        emissive = isSelected ? 0.85 : 0.6;
      } else if (floorFocus !== null) {
        if (u.floor === floorFocus) {
          color = COPPER;
          opacity = 0.8;
          emissive = 0.4;
        } else {
          color = DIM;
          opacity = 0.07;
          emissive = 0;
        }
      } else if (availabilityColors) {
        if (u.status === "available") {
          color = STATUS_AVAILABLE;
          opacity = 0.75;
          emissive = 0.3;
        } else if (u.status === "reserved") {
          color = STATUS_RESERVED;
          opacity = 0.75;
          emissive = 0.25;
        } else {
          color = STATUS_SOLD;
          opacity = 0.6;
          emissive = 0.05;
        }
      } else if (filterActive) {
        color = COPPER;
        opacity = 0.5;
        emissive = 0.3;
      }

      mat.color.set(color);
      mat.emissive.set(color);
      mat.emissiveIntensity = emissive;
      mat.opacity = opacity;
    }
  }, [units, matchedIds, filterActive, floorFocus, selectedId, hoveredId, availabilityColors, materials]);

  // Gentle pulse on the selected unit.
  useFrame(({ clock }) => {
    if (!selectedId) return;
    const mat = materials.get(selectedId);
    if (mat) mat.emissiveIntensity = 0.75 + 0.2 * Math.sin(clock.elapsedTime * 3.2);
  });

  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <>
      <primitive object={gltf.scene} visible={!showFlatActive} />

      {units.map((u) => {
        const v = visuals.get(u.meshName);
        const geo = geometries.get(u.id);
        const mat = materials.get(u.id);
        if (!v || !geo || !mat) return null;
        return (
          <mesh
            // The terrace camera stands inside the selected unit's box: markers would tint
            // the whole view and catch every drag as a hover/click, so they step aside.
            visible={!showFlatActive && !terraceMode}
            raycast={terraceMode || showFlatActive ? NO_RAYCAST : THREE.Mesh.prototype.raycast}
            key={u.id}
            geometry={geo}
            material={mat}
            position={v.center}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              onHoverUnit(u.id);
            }}
            onPointerOut={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              onHoverUnit(null);
            }}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onSelectUnit(u.id);
            }}
          />
        );
      })}

      {/* Discrete 3D badge on A-504 — the show-flat entrance. */}
      {!showFlatActive && showFlatBadgePos && showFlatUnit && (
        <Html position={showFlatBadgePos} center>
          <button
            type="button"
            onClick={() => onEnterShowFlat()}
            className="rounded-full border border-[#C8956C]/70 bg-[#072d2c]/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8956C] shadow-lg backdrop-blur-sm transition hover:bg-[#C8956C] hover:text-[#072d2c]"
          >
            {t.showFlat.badge}
          </button>
        </Html>
      )}

      {/* Show-flat interior — lazy GLB + first-person rig; mounted only on entry. */}
      {showFlatActive && showFlatAnchor && (
        <Suspense fallback={null}>
          <ShowFlatMode anchor={showFlatAnchor} onApi={onShowFlatApi} />
        </Suspense>
      )}

      <OrbitControls
        enabled={!showFlatActive}
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        target={[buildingCenter.x, buildingCenter.y, buildingCenter.z]}
        minDistance={terraceMode ? 2 : 14}
        maxDistance={terraceMode ? 42 : 260}
        minPolarAngle={0.08}
        maxPolarAngle={terraceMode ? Math.PI / 2 + 0.12 : Math.PI / 2 - 0.04}
        enablePan={!terraceMode}
        rotateSpeed={terraceMode ? 0.55 : 0.85}
        zoomSpeed={0.9}
      />
      <CameraRig
        focusRequest={focusRequest}
        controlsRef={controlsRef}
        units={units}
        visuals={visuals}
        showFlatActive={showFlatActive}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Glass reflections — a procedural sky on the building's glass only
// ---------------------------------------------------------------------------

function GlassReflections({ season, time }: { season: SeasonPreset; time: number }) {
  const gltf = useGLTF(GLB_URL);
  const gl = useThree((s) => s.gl);
  const elevation = useMemo(() => getSunState(season, time).elevationDeg, [season, time]);

  useEffect(() => {
    const env = createGlassEnv(gl, getAtmosphere(elevation));
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!GLASS_MATERIAL.test(mat.name)) return;
      // Shadow maps are opaque: canopies and balustrades must not cast solid shadows.
      mesh.castShadow = false;
      mat.envMap = env.texture;
      mat.envMapIntensity = GLASS_ENV_INTENSITY;
      mat.needsUpdate = true;
    });
    return () => env.dispose();
  }, [gl, gltf, elevation]);

  return null;
}

// ---------------------------------------------------------------------------
// Camera rig — animates toward focus requests, cancelled by user interaction
// ---------------------------------------------------------------------------

interface CameraAnim {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
  dur: number;
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function CameraRig({
  focusRequest,
  controlsRef,
  units,
  visuals,
  showFlatActive,
}: {
  focusRequest: FocusRequest | null;
  controlsRef: RefObject<OrbitControlsImpl | null>;
  units: AuraUnit[];
  visuals: Map<string, UnitVisual>;
  showFlatActive: boolean;
}) {
  const { camera } = useThree();
  const anim = useRef<CameraAnim | null>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const controls = controlsRef.current;
    if (!controls) return;

    const curDir = camera.position.clone().sub(controls.target);
    let toPos: THREE.Vector3;
    let toTarget: THREE.Vector3;

    switch (focusRequest.kind) {
      case "unit": {
        const unit = units.find((u) => u.id === focusRequest.id);
        const v = unit ? visuals.get(unit.meshName) : undefined;
        if (!unit || !v) return;
        const dist = THREE.MathUtils.clamp(v.size.length() * 1.9, 16, 46);
        // Preserve the user's current viewing azimuth; keep a slight elevation.
        const dir = curDir.clone();
        dir.y = Math.max(dir.y, dist * 0.25);
        dir.normalize();
        toTarget = v.center.clone();
        toPos = toTarget.clone().addScaledVector(dir, dist);
        break;
      }
      case "floor": {
        toTarget = new THREE.Vector3(...getFloorFocusTarget(focusRequest.floor));
        const dir = curDir.clone();
        dir.y = Math.max(dir.y, 6);
        dir.normalize();
        toPos = toTarget.clone().addScaledVector(dir, 52);
        break;
      }
      case "preset":
      case "orbit": {
        const id: CameraPresetId = focusRequest.kind === "preset" ? focusRequest.preset : "street";
        const g = getCameraPresets()[id];
        toPos = new THREE.Vector3(...g.pos);
        toTarget = new THREE.Vector3(...g.target);
        break;
      }
      case "terrace": {
        const unit = units.find((u) => u.id === focusRequest.id);
        const g = unit ? getTerraceCameraGoal(unit) : null;
        if (!g) return;
        toPos = new THREE.Vector3(...g.pos);
        toTarget = new THREE.Vector3(...g.target);
        break;
      }
    }

    anim.current = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos,
      toTarget,
      t: 0,
      dur: focusRequest.kind === "unit" ? 1.1 : 1.5,
    };
  }, [focusRequest, camera, controlsRef, units, visuals]);

  useFrame((_, delta) => {
    if (showFlatActive) {
      anim.current = null;
      return;
    }
    const a = anim.current;
    const controls = controlsRef.current;
    if (!a || !controls) return;
    a.t = Math.min(1, a.t + delta / a.dur);
    const e = easeInOutCubic(a.t);
    camera.position.lerpVectors(a.fromPos, a.toPos, e);
    controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
    if (a.t >= 1) anim.current = null;
  });

  // Any manual interaction cancels an in-flight camera animation.
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cancel = () => {
      anim.current = null;
    };
    controls.addEventListener("start", cancel);
    return () => controls.removeEventListener("start", cancel);
  }, [controlsRef]);

  return null;
}

// ---------------------------------------------------------------------------
// Root component — Canvas + overlays
// ---------------------------------------------------------------------------

export default function AuraBuildingScene(props: AuraBuildingSceneProps) {
  const { locale, units, hoveredId, terraceMode, showFlatActive } = props;
  const t = aura3dText(locale);
  const showFlatApiRef = useRef<ShowFlatApi | null>(null);
  const handleShowFlatApi = useCallback((api: ShowFlatApi) => {
    showFlatApiRef.current = api;
  }, []);
  const [modelReady, setModelReady] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  const hoveredUnit = useMemo(() => units.find((u) => u.id === hoveredId) ?? null, [units, hoveredId]);

  const handleReady = useCallback(() => setModelReady(true), []);

  // Pointer cursor: grab while orbiting, pointer over a unit.
  useEffect(() => {
    const el = wrapperRef.current;
    if (el) el.style.cursor = hoveredId ? "pointer" : "grab";
  }, [hoveredId]);

  const placeTooltip = useCallback((el: HTMLElement, x: number, y: number, w: number, h: number) => {
    const ew = el.offsetWidth || 220;
    const eh = el.offsetHeight || 100;
    let lx = x + 18;
    let ly = y + 18;
    if (lx + ew > w - 8) lx = x - ew - 18;
    if (ly + eh > h - 8) ly = y - eh - 18;
    el.style.transform = `translate(${Math.max(8, lx)}px, ${Math.max(8, ly)}px)`;
  }, []);

  const handleWrapperPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointerRef.current = { x, y };
      const el = tooltipRef.current;
      if (el) placeTooltip(el, x, y, rect.width, rect.height);
    },
    [placeTooltip],
  );

  // Position the tooltip when the hovered unit changes (uses the last pointer pos).
  useEffect(() => {
    const el = tooltipRef.current;
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (el && rect) placeTooltip(el, pointerRef.current.x, pointerRef.current.y, rect.width, rect.height);
  }, [hoveredUnit, placeTooltip]);

  const presets = useMemo(() => getCameraPresets(), []);
  const statusDot: Record<AuraUnit["status"], string> = {
    available: "bg-[#2fae7d]",
    reserved: "bg-[#d9a13b]",
    sold: "bg-[#6b6b73]",
  };

  return (
    <div
      ref={wrapperRef}
      className="relative h-full w-full overflow-hidden bg-[#0b1a19]"
      onPointerMove={handleWrapperPointerMove}
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ position: presets.street.pos, fov: 42, near: 0.5, far: 4000 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <SunLighting season={props.season} time={props.time} />
        <TrosarinaContext showFaza2={props.faza2} showFaza3={props.faza3} />
        <Suspense fallback={null}>
          <BuildingContent
            units={units}
            matchedIds={props.matchedIds}
            filterActive={props.filterActive}
            floorFocus={props.floorFocus}
            selectedId={props.selectedId}
            hoveredId={props.hoveredId}
            availabilityColors={props.availabilityColors}
            terraceMode={props.terraceMode}
            focusRequest={props.focusRequest}
            onHoverUnit={props.onHoverUnit}
            onSelectUnit={props.onSelectUnit}
            onReady={handleReady}
            locale={locale}
            showFlatActive={showFlatActive}
            onEnterShowFlat={props.onEnterShowFlat}
            onShowFlatApi={handleShowFlatApi}
          />
          <GlassReflections season={props.season} time={props.time} />
        </Suspense>
      </Canvas>

      {/* Hover tooltip */}
      {hoveredUnit && !terraceMode && (
        <div
          ref={tooltipRef}
          className="pointer-events-none absolute left-0 top-0 z-20 rounded-lg border border-[#C8956C]/40 bg-[#072d2c]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-sm"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-wider text-[#C8956C]">{hoveredUnit.id}</span>
            <span className={`h-2 w-2 rounded-full ${statusDot[hoveredUnit.status]}`} />
            <span className="text-[10px] uppercase tracking-widest text-[#faf6f0]/60">
              {t.status[hoveredUnit.status]}
            </span>
          </div>
          <div className="mt-1 text-xs text-[#faf6f0]">
            {formatArea(hoveredUnit.areaTotal)} · {t.floors.label(hoveredUnit.floor)}
          </div>
          <div className="mt-0.5 text-[10px] text-[#faf6f0]/50">{t.scene.clickForDetails}</div>
        </div>
      )}

      {/* Terrace-mode hint */}
      {terraceMode && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#072d2c]/85 px-4 py-1.5 text-[11px] tracking-wide text-[#faf6f0]/85 backdrop-blur-sm">
          {t.scene.terraceHint}
        </div>
      )}

      {/* Show-flat first-person hint + room teleport bar */}
      {showFlatActive && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-[#072d2c]/85 px-4 py-1.5 text-center text-[11px] tracking-wide text-[#faf6f0]/85 backdrop-blur-sm">
            {t.showFlat.hint}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-5 z-50 flex justify-center px-4">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-[#072d2c]/90 p-2 shadow-xl backdrop-blur-md">
              {(
                ["living", "kitchen", "bedroom", "bathroom", "terrace"] as ShowFlatRoom[]
              ).map((room) => (
                <button
                  key={room}
                  type="button"
                  onClick={() => showFlatApiRef.current?.teleportTo(room)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#faf6f0]/85 transition hover:border-[#C8956C] hover:text-[#C8956C]"
                >
                  {t.showFlat.rooms[room]}
                </button>
              ))}
              <button
                type="button"
                onClick={props.onExitShowFlat}
                className="rounded-lg border border-[#C8956C]/60 bg-[#C8956C]/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#C8956C] transition hover:bg-[#C8956C]/25"
              >
                {t.showFlat.exit}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Loading overlay */}
      <div
        className={`absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-[#072d2c] transition-opacity duration-700 ${
          modelReady ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
        aria-hidden={modelReady}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sites/auravozdovac/images/aura-logo.svg" alt="" className="h-16 w-auto opacity-90" />
        <div className="h-[3px] w-56 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/3 rounded-full bg-[#C8956C] animate-[aura-loader_1.2s_ease-in-out_infinite]" />
        </div>
        <p className="text-xs uppercase tracking-[0.25em] text-[#faf6f0]/80">{t.scene.loading}…</p>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#C8956C]/70">{t.scene.loadingHint}</p>
      </div>
    </div>
  );
}