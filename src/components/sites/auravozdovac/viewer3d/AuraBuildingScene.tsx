"use client";

/**
 * AuraBuildingScene — the native interactive 3D viewer for Aura Voždovac.
 *
 * - Loads public/sites/auravozdovac/models/aura-vozdovac.glb through drei's
 *   useGLTF (Draco + meshopt enabled by default; the GLB uses KHR_draco).
 * - The static building is merged into one mesh per material at load
 *   (lib/aura3d/merge-static.ts: 218 meshes → ~22 draw calls); shadows are
 *   rendered on demand (lib/aura3d/shadows.ts), so a typical frame is ~35 draws.
 * - Every UNIT_F* / COMM_PR_* hitbox mesh is mapped to its aura-units.json
 *   record. Invisible proxy boxes (exact envelope) take hover / click; the
 *   visual state lives in ONE merged overlay mesh with an RGBA colour per unit
 *   (inflated past the travertine so it is never hidden by the cladding):
 *     default             → no tint (the real facade is the hero)
 *     availability colors → available = warm emerald, reserved = amber, sold = grey
 *     floor focus         → that floor's units in copper, others untinted
 *     filter matches      → copper tint on matching units
 *   Hover / selection draw a brand-exact copper volume (+ outline when selected).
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
import { Canvas, useFrame, useThree, type RootState, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit } from "@/types/aura-units";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SeasonPreset } from "@/lib/aura3d/sun";
import { mergeStaticMeshes } from "@/lib/aura3d/merge-static";
import { enableOnDemandShadows, markShadowsDirty } from "@/lib/aura3d/shadows";
import { isUnderViewerUi, type ViewInsets } from "@/lib/aura3d/screen-safe";
import { getAuraBuildingCenter, SHOWFLAT_UNIT_ID } from "@/lib/aura3d/site-config";
import {
  getCameraPresets,
  getFloorFocusTarget,
  getTerraceCameraGoal,
  framingScale,
  TERRACE_PIVOT,
  type CameraPresetId,
} from "@/lib/aura3d/camera";
import { aura3dText, formatArea } from "@/lib/aura3d/i18n";
import SunLighting from "./SunLighting";
import TrosarinaContext from "./TrosarinaContext";
import ShowFlatMode, { type ShowFlatApi, type ShowFlatRoom } from "./ShowFlatMode";

const GLB_URL = "/sites/auravozdovac/models/aura-vozdovac.glb";

/**
 * @react-three/fiber 9.x (latest stable) still constructs a THREE.Clock, which
 * three r183+ flags as deprecated on every Canvas mount. That one known,
 * harmless third-party warning is dropped; every other three.js message is
 * forwarded to the console unchanged (stack-trace objects included).
 */
if (typeof window !== "undefined" && !THREE.getConsoleFunction()) {
  THREE.setConsoleFunction((type, message, ...params) => {
    if (type === "warn" && typeof message === "string" && message.startsWith("THREE.Clock:")) return;
    const first = params[0] as { isStackTrace?: boolean; getError?: (m: string) => Error } | undefined;
    const out = type === "error" ? console.error : type === "warn" ? console.warn : console.log;
    if (first?.isStackTrace && first.getError) out(first.getError(String(message)));
    else out(message, ...params);
  });
}

/** Glass in the GLB (windows, storefronts, balustrades) — the only materials that get an env map. */
const GLASS_MATERIAL = /^MAT_Glass_/;
const GLASS_ENV_INTENSITY = 1.6;

/** ACES filmic exposure — balanced for the sky PMREM + ~3 sun intensity. */
const TONE_EXPOSURE = 1.0;

declare global {
  interface Window {
    /** Dev-only handle for browser QA (render stats, camera framing). */
    __AURA3D__?: RootState;
  }
}

/** Renderer setup; dev builds also expose the R3F root state for automated browser QA. */
function handleCreated(state: RootState) {
  // Per-material clipping planes cut the building open around the show flat.
  state.gl.localClippingEnabled = true;
  enableOnDemandShadows(state.gl);
  if (process.env.NODE_ENV !== "production") window.__AURA3D__ = state;
}

/** Raycast stand-in for unit markers that must ignore the pointer. */
const NO_RAYCAST: THREE.Mesh["raycast"] = () => {};

const NO_INSETS: ViewInsets = { left: 0, right: 0 };

/** Unit tint volumes: horizontal inflation past the cladding / vertical gap between floors (m). */
const UNIT_INFLATE = 0.7;
const UNIT_FLOOR_GAP = 0.18;

/** Visual state colors (Aura palette). */
const COPPER = "#C8956C";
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
  /**
   * Desktop overlay panels covering the canvas edges (px): the projection is
   * shifted so the building stays centred in the part of the canvas the buyer
   * actually sees. Ignored below 768 px (panels become sheets there).
   */
  viewInsets?: ViewInsets;
}

// Imperative three.js mutations live in plain functions: the React Compiler
// lint forbids mutating memoised hook values inside the component body.

interface OverlayBuffers {
  color: THREE.BufferAttribute;
  ranges: Map<string, [number, number]>;
}

interface OverlayState {
  matchedIds: Set<string>;
  filterActive: boolean;
  floorFocus: number | null;
  selectedId: string | null;
  hoveredId: string | null;
  availabilityColors: boolean;
}

/** Write each unit's RGBA tint into the merged overlay's vertex colours. */
function paintOverlay(overlay: OverlayBuffers, units: AuraUnit[], st: OverlayState): void {
  const arr = overlay.color.array as Float32Array;
  const c = new THREE.Color();
  for (const u of units) {
    const range = overlay.ranges.get(u.id);
    if (!range) continue;
    const matched = st.matchedIds.has(u.id);
    const isHighlighted = u.id === st.selectedId || u.id === st.hoveredId;
    let color = COPPER;
    let alpha = 0;
    if (!matched || isHighlighted) {
      alpha = 0;
    } else if (st.floorFocus !== null && u.floor !== st.floorFocus) {
      alpha = 0;
    } else if (st.availabilityColors) {
      color = u.status === "available" ? STATUS_AVAILABLE : u.status === "reserved" ? STATUS_RESERVED : STATUS_SOLD;
      alpha = u.status === "sold" ? 0.42 : 0.55;
    } else if (st.floorFocus !== null) {
      alpha = 0.5;
    } else if (st.filterActive) {
      alpha = 0.38;
    }
    c.set(color);
    const [start, count] = range;
    for (let i = start; i < start + count; i++) {
      arr[i * 4] = c.r;
      arr[i * 4 + 1] = c.g;
      arr[i * 4 + 2] = c.b;
      arr[i * 4 + 3] = alpha;
    }
  }
  overlay.color.needsUpdate = true;
}

function placeCamera(camera: THREE.Camera, controls: OrbitControlsImpl, pos: Vec3Tuple, target: Vec3Tuple): void {
  camera.position.set(...pos);
  controls.target.set(...target);
  controls.update();
}

type Vec3Tuple = [number, number, number];

function pulseHighlight(mat: THREE.MeshBasicMaterial, t: number): void {
  mat.opacity = 0.52 + 0.1 * Math.sin(t * 3.2);
}

function syncGlassEnv(glass: THREE.MeshStandardMaterial[], env: THREE.Texture | null): void {
  for (const mat of glass) {
    if (mat.envMap === env) continue;
    mat.envMap = env;
    mat.envMapIntensity = GLASS_ENV_INTENSITY;
    mat.needsUpdate = true;
  }
}

interface UnitVisual {
  center: THREE.Vector3;
  size: THREE.Vector3;
}

// ---------------------------------------------------------------------------
// Scene content (inside Suspense — the GLB has loaded here)
// ---------------------------------------------------------------------------

/**
 * The discrete "Ogledni stan · uđi" badge on A-504. It fades out whenever its
 * projection would sit under the sidebar, floor rail, drawer or bottom bar.
 */
function ShowFlatBadge({
  position,
  label,
  insets,
  onEnter,
}: {
  position: THREE.Vector3;
  label: string;
  insets: ViewInsets;
  onEnter: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const shown = useRef(true);
  const p = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const el = ref.current;
    if (!el) return;
    p.copy(position).project(camera);
    const x = ((p.x + 1) / 2) * size.width;
    const y = ((1 - p.y) / 2) * size.height;
    // Keep the whole pill (≈ 170 × 30 px) clear of the UI, not just its centre.
    const visible =
      p.z < 1 &&
      !isUnderViewerUi(x - 90, y, size.width, size.height, insets) &&
      !isUnderViewerUi(x + 90, y + 16, size.width, size.height, insets);
    if (visible !== shown.current) {
      shown.current = visible;
      setBadgeVisible(el, visible);
    }
  });
  return (
    <Html position={position} center zIndexRange={[20, 0]}>
      <button
        ref={ref}
        type="button"
        onClick={() => onEnter()}
        className="whitespace-nowrap rounded-full border border-[#C8956C]/70 bg-[#072d2c]/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8956C] shadow-lg backdrop-blur-sm transition hover:bg-[#C8956C] hover:text-[#072d2c]"
      >
        {label}
      </button>
    </Html>
  );
}

function setBadgeVisible(el: HTMLElement, visible: boolean): void {
  el.style.opacity = visible ? "1" : "0";
  el.style.pointerEvents = visible ? "auto" : "none";
  el.style.visibility = visible ? "visible" : "hidden";
}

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
  viewInsets = NO_INSETS,
}: Omit<AuraBuildingSceneProps, "season" | "time" | "faza2" | "faza3" | "onExitShowFlat"> & {
  onReady: () => void;
  onShowFlatApi: (api: ShowFlatApi) => void;
}) {
  const gltf = useGLTF(GLB_URL);
  const gl = useThree((st) => st.gl);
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
    return {
      x: v.center.x,
      z: v.center.z,
      floorY: v.center.y - v.size.y / 2,
      facadeZ: v.center.z + v.size.z / 2 - 0.05,
    };
  }, [showFlatUnit, visuals]);
  const showFlatBadgePos = useMemo(() => {
    if (!showFlatUnit) return null;
    const v = visuals.get(showFlatUnit.meshName);
    if (!v) return null;
    return new THREE.Vector3(v.center.x, v.center.y, v.center.z + v.size.z / 2 + 0.3);
  }, [showFlatUnit, visuals]);

  // One box geometry per unit for the invisible raycast proxies (exact
  // envelope) and one inflated past the cladding for the hover/selection glow.
  const geometries = useMemo(() => {
    const g = new Map<string, THREE.BoxGeometry>();
    for (const u of units) {
      const v = visuals.get(u.meshName);
      if (!v) continue;
      g.set(u.id, new THREE.BoxGeometry(v.size.x, v.size.y, v.size.z));
    }
    return g;
  }, [units, visuals]);
  const glowEdges = useMemo(() => {
    const g = new Map<string, THREE.EdgesGeometry>();
    for (const u of units) {
      const v = visuals.get(u.meshName);
      if (!v) continue;
      const box = new THREE.BoxGeometry(v.size.x + UNIT_INFLATE, v.size.y - UNIT_FLOOR_GAP, v.size.z + UNIT_INFLATE);
      g.set(u.id, new THREE.EdgesGeometry(box));
      box.dispose();
    }
    return g;
  }, [units, visuals]);
  const glowGeometries = useMemo(() => {
    const g = new Map<string, THREE.BoxGeometry>();
    for (const u of units) {
      const v = visuals.get(u.meshName);
      if (!v) continue;
      g.set(u.id, new THREE.BoxGeometry(v.size.x + UNIT_INFLATE, v.size.y - UNIT_FLOOR_GAP, v.size.z + UNIT_INFLATE));
    }
    return g;
  }, [units, visuals]);

  // State overlay: every unit box merged into ONE mesh with an RGBA vertex
  // colour per unit — availability colours, floor focus and filter matches
  // cost a single draw call instead of 75 transparent ones.
  const overlay = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const ranges = new Map<string, [number, number]>();
    let offset = 0;
    for (const u of units) {
      const v = visuals.get(u.meshName);
      if (!v) continue;
      // The hitboxes trace the structural envelope; travertine, fascias and
      // balustrades stand up to ~0.3 m proud of it, so the tint volume is
      // inflated past the cladding (and trimmed vertically so floors read apart).
      const box = new THREE.BoxGeometry(
        v.size.x + UNIT_INFLATE,
        v.size.y - UNIT_FLOOR_GAP,
        v.size.z + UNIT_INFLATE,
      ).toNonIndexed();
      box.deleteAttribute("uv");
      box.translate(v.center.x, v.center.y, v.center.z);
      const n = box.attributes.position.count;
      ranges.set(u.id, [offset, n]);
      offset += n;
      parts.push(box);
    }
    const geometry = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    parts.forEach((p) => p.dispose());
    const color = new THREE.BufferAttribute(new Float32Array(offset * 4), 4);
    color.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("color", color);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    return { geometry, material, color, ranges };
  }, [units, visuals]);

  // Hover / selection highlight — exact brand copper (unlit, not tone
  // mapped), so the selection reads the same at 09:15 sun and at dusk.
  const highlightMats = useMemo(
    () => ({
      hover: new THREE.MeshBasicMaterial({
        color: COPPER,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
      selected: new THREE.MeshBasicMaterial({
        color: COPPER,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    }),
    [],
  );

  useEffect(
    () => () => {
      geometries.forEach((g) => g.dispose());
      glowGeometries.forEach((g) => g.dispose());
      glowEdges.forEach((g) => g.dispose());
      overlay.geometry.dispose();
      overlay.material.dispose();
      highlightMats.hover.dispose();
      highlightMats.selected.dispose();
    },
    [geometries, glowGeometries, glowEdges, overlay, highlightMats],
  );

  // One-time scene preparation: merge the static building into one mesh per
  // material (218 → ~22 draw calls), shadows on everything but glass, glass
  // without depth writes (thin transparent panes must not hide each other),
  // and hide the original hitbox meshes (the raycast proxies replace them).
  useEffect(() => {
    mergeStaticMeshes(gltf.scene, (m) => /^UNIT_|^COMM_/.test(m.name));
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (o.name.startsWith("UNIT_") || o.name.startsWith("COMM_")) {
        mesh.visible = false;
        return;
      }
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const glass = GLASS_MATERIAL.test(mat.name);
      mesh.castShadow = !glass;
      mesh.receiveShadow = true;
      if (glass) mat.depthWrite = false;
    });
    markShadowsDirty(gl);
  }, [gltf, gl]);

  // Show flat: cut the building open exactly where the furnished A-504 sits —
  // a box of six outward-facing planes with clipIntersection, so only
  // fragments inside ALL of them (inside the box) are discarded, shadows
  // included. Everything around it (slabs, neighbouring loggias, the facade)
  // stays, so the terrace view is the real building over Gostivarska.
  const [showFlatBounds, setShowFlatBounds] = useState<THREE.Box3 | null>(null);
  useEffect(() => {
    const mats = new Set<THREE.Material>();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !Array.isArray(mesh.material)) mats.add(mesh.material);
    });
    let planes: THREE.Plane[] | null = null;
    if (showFlatBounds) {
      const b = showFlatBounds.clone().expandByScalar(0.04);
      planes = [
        new THREE.Plane(new THREE.Vector3(1, 0, 0), -b.max.x),
        new THREE.Plane(new THREE.Vector3(-1, 0, 0), b.min.x),
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -b.max.y),
        new THREE.Plane(new THREE.Vector3(0, -1, 0), b.min.y),
        new THREE.Plane(new THREE.Vector3(0, 0, 1), -(b.max.z + 0.3)),
        new THREE.Plane(new THREE.Vector3(0, 0, -1), b.min.z),
      ];
    }
    mats.forEach((m) => {
      m.clippingPlanes = planes;
      m.clipIntersection = planes !== null;
      m.clipShadows = planes !== null;
      m.needsUpdate = true;
    });
    markShadowsDirty(gl);
  }, [gltf, gl, showFlatBounds]);

  // Apply the per-unit visual state to the overlay colours.
  useEffect(() => {
    paintOverlay(overlay, units, {
      matchedIds,
      filterActive,
      floorFocus,
      selectedId,
      hoveredId,
      availabilityColors,
    });
  }, [units, matchedIds, filterActive, floorFocus, selectedId, hoveredId, availabilityColors, overlay]);

  // Gentle pulse on the selected unit.
  useFrame(({ clock }) => {
    if (selectedId) pulseHighlight(highlightMats.selected, clock.elapsedTime);
  });

  useEffect(() => {
    onReady();
  }, [onReady]);

  return (
    <>
      {/* The building stays visible in the show flat — it is only cut open
          inside the flat's bounds (see the clipping effect above). */}
      <primitive object={gltf.scene} />

      {/* Availability / floor / filter tint — one draw call for all units. */}
      <mesh
        geometry={overlay.geometry}
        material={overlay.material}
        visible={!showFlatActive && !terraceMode}
        renderOrder={2}
        raycast={NO_RAYCAST}
      />

      {/* Hover + selection highlight (never in terrace mode: the camera stands inside the unit). */}
      {!showFlatActive && !terraceMode &&
        [
          { id: hoveredId !== selectedId ? hoveredId : null, mat: highlightMats.hover },
          { id: selectedId, mat: highlightMats.selected },
        ].map(({ id, mat }, i) => {
          const unit = id ? units.find((u) => u.id === id) : null;
          const v = unit ? visuals.get(unit.meshName) : undefined;
          const geo = unit ? glowGeometries.get(unit.id) : undefined;
          if (!v || !geo) return null;
          return (
            <mesh key={i} geometry={geo} material={mat} position={v.center} renderOrder={3} raycast={NO_RAYCAST} />
          );
        })}

      {/* Crisp copper outline on the selected unit. */}
      {!showFlatActive && !terraceMode && selectedId && (() => {
        const unit = units.find((u) => u.id === selectedId);
        const v = unit ? visuals.get(unit.meshName) : undefined;
        const edges = unit ? glowEdges.get(unit.id) : undefined;
        if (!v || !edges) return null;
        return (
          <lineSegments geometry={edges} position={v.center} renderOrder={4} raycast={NO_RAYCAST}>
            <lineBasicMaterial color={COPPER} transparent opacity={0.95} toneMapped={false} />
          </lineSegments>
        );
      })()}

      {/* Invisible raycast proxies — hover / click targets for every unit. */}
      {units.map((u) => {
        const v = visuals.get(u.meshName);
        const geo = geometries.get(u.id);
        if (!v || !geo) return null;
        return (
          <mesh
            // The terrace camera stands inside the selected unit's box: proxies
            // would catch every drag as a hover/click, so they step aside.
            visible={false}
            raycast={terraceMode || showFlatActive ? NO_RAYCAST : THREE.Mesh.prototype.raycast}
            key={u.id}
            geometry={geo}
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
      {!showFlatActive && !terraceMode && showFlatBadgePos && showFlatUnit && (
        <ShowFlatBadge
          position={showFlatBadgePos}
          label={t.showFlat.badge}
          insets={viewInsets}
          onEnter={onEnterShowFlat}
        />
      )}

      {/* Show-flat interior — lazy GLB + first-person rig; mounted only on entry. */}
      {showFlatActive && showFlatAnchor && (
        <Suspense fallback={null}>
          <ShowFlatMode anchor={showFlatAnchor} onApi={onShowFlatApi} onBounds={setShowFlatBounds} />
        </Suspense>
      )}

      <OrbitControls
        enabled={!showFlatActive}
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        target={[buildingCenter.x, buildingCenter.y, buildingCenter.z]}
        minDistance={terraceMode ? TERRACE_PIVOT * 0.9 : 14}
        maxDistance={terraceMode ? TERRACE_PIVOT * 1.1 : 260}
        minPolarAngle={terraceMode ? Math.PI / 2 - 0.55 : 0.08}
        maxPolarAngle={terraceMode ? Math.PI / 2 + 0.55 : Math.PI / 2 - 0.04}
        enablePan={!terraceMode}
        enableZoom={!terraceMode}
        rotateSpeed={terraceMode ? 0.35 : 0.85}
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
// Glass reflections — the building's glass mirrors the live sky PMREM
// ---------------------------------------------------------------------------

/**
 * SunLighting publishes the sky as scene.environment. Glass needs it as its
 * own envMap (envMapIntensity only scales material.envMap), so the handful of
 * MAT_Glass_* materials are re-pointed whenever the sky is rebuilt.
 */
function GlassReflections() {
  const gltf = useGLTF(GLB_URL);
  const glass = useMemo(() => {
    const set = new Set<THREE.MeshStandardMaterial>();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (GLASS_MATERIAL.test(mat.name)) set.add(mat);
    });
    return [...set];
  }, [gltf]);

  useFrame(({ scene }) => syncGlassEnv(glass, scene.environment));

  return null;
}

// ---------------------------------------------------------------------------
// View inset — keeps the subject centred beside the sidebar / drawer
// ---------------------------------------------------------------------------

function ViewInset({ left, right }: { left: number; right: number }) {
  const shift = useRef(0);
  useFrame(({ camera, size }, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    const want = size.width >= 768 ? (left - right) / 2 : 0;
    shift.current += (want - shift.current) * (1 - Math.exp(-Math.min(delta, 0.1) * 7));
    if (want === 0 && Math.abs(shift.current) < 0.5) {
      shift.current = 0;
      if (cam.view?.enabled) cam.clearViewOffset();
      return;
    }
    cam.setViewOffset(size.width, size.height, -shift.current, 0, size.width, size.height);
  });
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
  const { camera, size } = useThree();
  const anim = useRef<CameraAnim | null>(null);

  // First frame: frame the hero preset for the actual canvas aspect (phones
  // need the camera further back than the desktop default).
  const framed = useRef(false);
  useEffect(() => {
    const controls = controlsRef.current;
    if (framed.current || !controls || size.width === 0) return;
    framed.current = true;
    const g = getCameraPresets(size.width / Math.max(1, size.height)).street;
    placeCamera(camera, controls, g.pos, g.target);
  }, [camera, controlsRef, size]);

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
        // Far enough to read the unit with its floor and neighbours.
        const dist = THREE.MathUtils.clamp(v.size.length() * 3.4, 38, 70) * framingScale(size.width / Math.max(1, size.height));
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
        // Whole floor across the facade in frame.
        toPos = toTarget.clone().addScaledVector(dir, 78 * framingScale(size.width / Math.max(1, size.height)));
        break;
      }
      case "preset":
      case "orbit": {
        const id: CameraPresetId = focusRequest.kind === "preset" ? focusRequest.preset : "street";
        const g = getCameraPresets(size.width / Math.max(1, size.height))[id];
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
  }, [focusRequest, camera, controlsRef, units, visuals, size]);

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
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: TONE_EXPOSURE,
        }}
        onCreated={handleCreated}
      >
        <SunLighting season={props.season} time={props.time} />
        <ViewInset left={props.viewInsets?.left ?? 0} right={props.viewInsets?.right ?? 0} />
        <TrosarinaContext
          showFaza2={props.faza2}
          showFaza3={props.faza3}
          viewInsets={props.viewInsets}
          phaseLabels={{
            faza2: `${t.phases.faza2} — ${t.phases.soon}`,
            faza3: `${t.phases.faza3} — ${t.phases.soon}`,
          }}
        />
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
            viewInsets={props.viewInsets}
          />
          <GlassReflections />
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