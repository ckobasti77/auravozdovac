"use client";

/**
 * ShowFlatMode — the lazy-loaded "Ogledni stan / Show Flat" experience for
 * unit A-504.
 *
 * - The showflat GLB (public/sites/auravozdovac/models/aura-showflat.glb) is
 *   loaded through drei's useGLTF *only while this component is mounted* — the
 *   parent renders it solely after the buyer clicks the entry badge/button, so
 *   the initial /stanovi bundle never fetches the file.
 * - Placement is 1:1 with the real A-504 volume: the building GLB is mounted
 *   unrotated at the world origin, so the showflat is placed in that same
 *   frame — its floor sits on A-504's finished floor level, it is centred on
 *   the unit across the facade and its terrace edge lands on the street-facade
 *   line, where the real loggia is. Its glazing faces the GLB's +Z (Gostivarska,
 *   real bearing ≈ 66° ENE). The parent keeps the building visible and clips
 *   it only inside the flat's bounds (onBounds), so from the terrace the
 *   neighbouring loggias, slabs, the street and the real sun are all there.
 * - The scene is optimised once (identical materials deduplicated, static
 *   meshes merged per material) and lit by its baked emissive lightmaps plus a
 *   warm 2700 K fill; sun shadows come from the shell and furniture.
 * - Entry flight: a curved path from the orbit camera to the front of the
 *   loggia and onto the terrace, turning to face the living room — it never
 *   passes through a wall.
 * - First-person controls: drag to look (eye height 1.65 m, natural 55° lens —
 *   not a wide 80°), click the WALK_* floor to glide there, WASD / arrow keys
 *   to walk, and a room-teleport API for the bottom bar.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { PerspectiveCamera, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { mergeStaticMeshes } from "@/lib/aura3d/merge-static";
import { markShadowsDirty } from "@/lib/aura3d/shadows";

const SHOWFLAT_GLB = "/sites/auravozdovac/models/aura-showflat.glb";

/** Eye height above the showflat floor (metres). */
const EYE_HEIGHT = 1.65;
/** Natural interior lens — deliberately not a wide 80° ("the wrong lens"). */
const FOV = 55;
/** Walk speed (metres / second). */
const WALK_SPEED = 2.4;
/** Pointer travel (px) beyond which a press is a drag (look), not a click (walk). */
const DRAG_THRESHOLD = 6;

export type ShowFlatRoom = "living" | "kitchen" | "bedroom" | "bathroom" | "terrace";

/**
 * Room teleport targets in showflat-local (x, z) — the centres of the WALK_*
 * floor zones baked into the GLB, except the bedroom (centre is the bed) and
 * kitchen (pulled slightly toward the living room to frame the full island).
 */
export const SHOWFLAT_ROOMS: Record<ShowFlatRoom, [number, number]> = {
  living: [0, -3],
  kitchen: [1.15, -1.35],
  bedroom: [1.7, -5.3],
  bathroom: [-0.8, -6.5],
  terrace: [0, 0.3],
};

/** What the visitor faces on arrival: showflat-local (x, height above floor, z). */
const ROOM_LOOK_AT: Record<ShowFlatRoom, [number, number, number]> = {
  living: [1.8, 1.18, -1.1], // corner sofa, art and the terrace beyond
  kitchen: [-1.2, 1.12, -3.9], // full waterfall island, stools, backsplash and ovens
  bedroom: [1.6, 0.95, -7.9], // bed, headboard and both lamps
  bathroom: [-1.6, 1.45, -5.6], // basin and the round LED mirror
  terrace: [0, -0.4, 10], // the view over Voždovac, railing + planter in the foreground
};

/** Arrival: standing on the terrace, facing into the living room. */
const ARRIVAL_LOOK_AT: [number, number, number] = [0.6, 1.25, -4];

/** World anchor for the showflat: A-504's centre (x, z), finished-floor Y and street-facade line Z. */
export interface ShowFlatAnchor {
  x: number;
  z: number;
  floorY: number;
  /** World Z of the unit's outer (street) face — the loggia edge. */
  facadeZ: number;
}

export interface ShowFlatApi {
  /** Smoothly glide the camera to a room, turning it towards the room's best view. */
  teleportTo: (room: ShowFlatRoom) => void;
}

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Camera yaw / pitch that faces a room's look-at point from its teleport target. */
function roomView(room: ShowFlatRoom): { yaw: number; pitch: number } {
  const [x, z] = SHOWFLAT_ROOMS[room];
  const [lx, ly, lz] = ROOM_LOOK_AT[room];
  const dx = lx - x;
  const dz = lz - z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ly - EYE_HEIGHT, Math.hypot(dx, dz)) };
}

/** Yaw / pitch for the arrival pose on the terrace (facing the living room). */
function arrivalView(): { yaw: number; pitch: number } {
  const [x, z] = SHOWFLAT_ROOMS.terrace;
  const [lx, ly, lz] = ARRIVAL_LOOK_AT;
  const dx = lx - x;
  const dz = lz - z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ly - EYE_HEIGHT, Math.hypot(dx, dz)) };
}

interface Glide {
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  /** Set by room teleports only; click-to-walk keeps the visitor's own view direction. */
  turn?: { fromYaw: number; deltaYaw: number; fromPitch: number; toPitch: number };
}

// ---------------------------------------------------------------------------
// First-person rig — flight-in, drag-look, click-to-walk, WASD
// ---------------------------------------------------------------------------

interface RigProps {
  walkMeshes: THREE.Object3D[];
  eyeY: number;
  /** Terrace arrival point (world). */
  terrace: THREE.Vector3;
  /** Room teleport targets (world), keyed by room. */
  roomWorld: Record<ShowFlatRoom, THREE.Vector3>;
}

const FirstPersonRig = forwardRef<ShowFlatApi, RigProps>(function FirstPersonRig(
  { walkMeshes, eyeY, terrace, roomWorld },
  ref,
) {
  const { camera, gl } = useThree();
  const yaw = useRef(Math.PI); // π faces +Z (south) — out of the terrace
  const pitch = useRef(0);
  const lookEuler = useRef(new THREE.Euler(0, 0, 0, "YXZ"));
  const pos = useRef(terrace.clone());
  const keys = useRef<Set<string>>(new Set());
  const drag = useRef({ active: false, lastX: 0, lastY: 0, moved: 0 });
  const glide = useRef<Glide | null>(null);
  const flight = useRef<{
    path: THREE.CatmullRomCurve3;
    fromQ: THREE.Quaternion;
    toQ: THREE.Quaternion;
    t: number;
    dur: number;
  } | null>(null);
  const raycaster = useRef(new THREE.Raycaster());

  // Opening flight: from wherever the orbit camera was, swing in front of the
  // loggia and glide onto the terrace, turning to face the living room — the
  // path never crosses the facade, it enters through the open loggia.
  useEffect(() => {
    const view = arrivalView();
    const toQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(view.pitch, view.yaw, 0, "YXZ"));
    const start = camera.position.clone();
    const approach = terrace.clone().add(new THREE.Vector3(0, 1.2, 9));
    const porch = terrace.clone().add(new THREE.Vector3(0, 0.25, 2.2));
    flight.current = {
      path: new THREE.CatmullRomCurve3([start, approach, porch, terrace.clone()], false, "centripetal"),
      fromQ: camera.quaternion.clone(),
      toQ,
      t: 0,
      dur: 2.6,
    };
    yaw.current = view.yaw;
    pitch.current = view.pitch;
    pos.current.copy(terrace);
  }, [camera, terrace]);

  useImperativeHandle(
    ref,
    () => ({
      teleportTo(room: ShowFlatRoom) {
        flight.current = null;
        const view = roomView(room);
        const turn = view.yaw - yaw.current;
        // Shortest way round, however often the visitor has spun.
        const deltaYaw = Math.atan2(Math.sin(turn), Math.cos(turn));
        glide.current = {
          from: pos.current.clone(),
          to: roomWorld[room].clone(),
          t: 0,
          // Up to 0.7 s longer for a half turn, so the room never whips past.
          dur: 0.9 + (0.7 * Math.abs(deltaYaw)) / Math.PI,
          turn: { fromYaw: yaw.current, deltaYaw, fromPitch: pitch.current, toPitch: view.pitch },
        };
      },
    }),
    [roomWorld],
  );

  // Click-to-walk: raycast the WALK_* floor and glide the camera to the hit.
  const handleWalkClick = useCallback(
    (e: PointerEvent) => {
      if (flight.current) return;
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.current.setFromCamera(ndc, camera);
      const hits = raycaster.current.intersectObjects(walkMeshes, false);
      if (hits.length === 0) return;
      const p = hits[0].point;
      glide.current = {
        from: pos.current.clone(),
        to: new THREE.Vector3(p.x, eyeY, p.z),
        t: 0,
        dur: 0.9,
      };
    },
    [gl, camera, walkMeshes, eyeY],
  );

  // Pointer (drag = look, tap = walk) + keyboard (WASD / arrows).
  useEffect(() => {
    const el = gl.domElement;
    const activeKeys = keys.current;
    const onPointerDown = (e: PointerEvent) => {
      drag.current = { active: true, lastX: e.clientX, lastY: e.clientY, moved: 0 };
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* capture unsupported — drag still tracked */
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!drag.current.active) return;
      const dx = e.clientX - drag.current.lastX;
      const dy = e.clientY - drag.current.lastY;
      drag.current.lastX = e.clientX;
      drag.current.lastY = e.clientY;
      drag.current.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.current.moved > DRAG_THRESHOLD) {
        flight.current = null;
        glide.current = null;
        yaw.current -= dx * 0.005;
        pitch.current = THREE.MathUtils.clamp(
          pitch.current - dy * 0.005,
          -Math.PI / 2 + 0.05,
          Math.PI / 2 - 0.05,
        );
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      const wasDrag = drag.current.moved > DRAG_THRESHOLD;
      drag.current.active = false;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (!wasDrag) handleWalkClick(e);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
        activeKeys.add(k);
        flight.current = null;
        glide.current = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      activeKeys.delete(e.key.toLowerCase());
    };
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      activeKeys.clear();
    };
  }, [gl, handleWalkClick]);

  useFrame((_, delta) => {
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + Math.min(delta, 0.05) / f.dur);
      const e = easeInOutCubic(f.t);
      f.path.getPointAt(e, camera.position);
      // Turn early (first 70 % of the path) so the last metres are a calm glide.
      camera.quaternion.slerpQuaternions(f.fromQ, f.toQ, easeInOutCubic(Math.min(1, e / 0.7)));
      if (f.t >= 1) flight.current = null;
      return;
    }

    const g = glide.current;
    if (g) {
      g.t = Math.min(1, g.t + delta / g.dur);
      const e = easeInOutCubic(g.t);
      pos.current.lerpVectors(g.from, g.to, e);
      if (g.turn) {
        yaw.current = g.turn.fromYaw + g.turn.deltaYaw * e;
        pitch.current = THREE.MathUtils.lerp(g.turn.fromPitch, g.turn.toPitch, e);
      }
      if (g.t >= 1) glide.current = null;
    } else {
      const fwd =
        (keys.current.has("w") || keys.current.has("arrowup") ? 1 : 0) -
        (keys.current.has("s") || keys.current.has("arrowdown") ? 1 : 0);
      const strafe =
        (keys.current.has("d") || keys.current.has("arrowright") ? 1 : 0) -
        (keys.current.has("a") || keys.current.has("arrowleft") ? 1 : 0);
      if (fwd !== 0 || strafe !== 0) {
        const sin = Math.sin(yaw.current);
        const cos = Math.cos(yaw.current);
        let dx = fwd * -sin + strafe * cos;
        let dz = fwd * -cos + strafe * -sin;
        const len = Math.hypot(dx, dz);
        if (len > 0) {
          dx /= len;
          dz /= len;
          pos.current.x += dx * WALK_SPEED * delta;
          pos.current.z += dz * WALK_SPEED * delta;
        }
      }
    }

    camera.position.set(pos.current.x, eyeY, pos.current.z);
    lookEuler.current.set(pitch.current, yaw.current, 0, "YXZ");
    camera.quaternion.setFromEuler(lookEuler.current);
  });

  return null;
});

// ---------------------------------------------------------------------------
// ShowFlatMode — loads + places the GLB, hosts the rig
// ---------------------------------------------------------------------------

interface ShowFlatModeProps {
  anchor: ShowFlatAnchor;
  onApi: (api: ShowFlatApi) => void;
  /** World-space bounds of the placed flat (the building is clipped there), null on unmount. */
  onBounds?: (box: THREE.Box3 | null) => void;
}

/** Shell / large-furniture groups that cast sun shadows inside the flat. */
const SHADOW_CASTERS = /^(SM_Shell|SM_Shell_Exterior|SM_BuiltIn|SM_Loose|SM_Bath)$/;

/** Stable signature of a material's look — identical-looking duplicates share one instance. */
function materialSignature(m: THREE.Material): string {
  const s = m as THREE.MeshPhysicalMaterial;
  const tex = (t?: THREE.Texture | null) =>
    t ? `${t.source.uuid}:${t.channel}:${t.repeat.x},${t.repeat.y}:${t.offset.x},${t.offset.y}:${t.rotation}` : "-";
  return [
    m.type,
    s.color?.getHexString(),
    s.emissive?.getHexString(),
    s.emissiveIntensity,
    s.roughness,
    s.metalness,
    s.transmission ?? 0,
    s.ior ?? 0,
    tex(s.map),
    tex(s.normalMap),
    s.normalScale ? `${s.normalScale.x},${s.normalScale.y}` : "",
    tex(s.roughnessMap),
    tex(s.metalnessMap),
    tex(s.emissiveMap),
    tex(s.aoMap),
    tex(s.alphaMap),
    m.transparent,
    m.opacity,
    m.alphaTest,
    m.side,
    m.depthWrite,
    s.vertexColors,
    s.flatShading,
  ].join("|");
}

/**
 * One-time optimisation of the cached show-flat scene: 82 exported materials
 * collapse to their unique looks, then every static mesh is merged per
 * material (the WALK_* floors stay separate — they are the click-to-walk
 * raycast targets). ~140 → ~45 draw calls inside the flat.
 */
function prepareShowFlat(root: THREE.Object3D): void {
  if (root.userData.auraShowFlatReady) return;
  const canonical = new Map<string, THREE.Material>();
  const topName = (o: THREE.Object3D) => {
    let n: THREE.Object3D = o;
    while (n.parent && n.parent !== root) n = n.parent;
    return n.name;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const key = materialSignature(mesh.material);
    const existing = canonical.get(key);
    if (existing && existing !== mesh.material) mesh.material = existing;
    else canonical.set(key, mesh.material);
    const glass = mesh.material.transparent;
    mesh.castShadow = !glass && SHADOW_CASTERS.test(topName(mesh));
    mesh.receiveShadow = true;
  });
  mergeStaticMeshes(root, (m) => topName(m).startsWith("WALK_"));
  root.userData.auraShowFlatReady = true;
}

export default function ShowFlatMode({ anchor, onApi, onBounds }: ShowFlatModeProps) {
  const gltf = useGLTF(SHOWFLAT_GLB);
  const rigRef = useRef<ShowFlatApi>(null);
  const camera = useThree((s) => s.camera);
  // Capture the orbit camera's pose once, at mount (before the declarative
  // show-flat camera takes over), so the fly-in is continuous from wherever
  // the buyer was orbiting. Mutating the shared camera is forbidden by the
  // React Compiler lint rules, so the swap is a drei <PerspectiveCamera>.
  const [flyIn] = useState(() => ({
    pos: camera.position.clone(),
    quat: camera.quaternion.clone(),
  }));

  // Placement + walkable meshes, computed once from the loaded scene graph.
  const { offset, walkMeshes, eyeY, terrace, roomWorld, worldBox } = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const center = box.getCenter(new THREE.Vector3());
    // The showflat's walkable floor is its local y = 0 plane: it sits on the
    // unit's finished floor level, centred on the unit across the facade, and
    // its terrace edge lands on the street-facade line — exactly where the real
    // A-504 loggia is (the building is then clipped only inside these bounds).
    const off = new THREE.Vector3(anchor.x - center.x, anchor.floorY, anchor.facadeZ - box.max.z);
    const walk: THREE.Object3D[] = [];
    gltf.scene.traverse((o) => {
      if (o.name && o.name.startsWith("WALK_") && (o as THREE.Mesh).isMesh) walk.push(o);
    });
    const eye = anchor.floorY + EYE_HEIGHT;
    const terraceV = new THREE.Vector3(
      SHOWFLAT_ROOMS.terrace[0] + off.x,
      eye,
      SHOWFLAT_ROOMS.terrace[1] + off.z,
    );
    const rooms = {} as Record<ShowFlatRoom, THREE.Vector3>;
    (Object.keys(SHOWFLAT_ROOMS) as ShowFlatRoom[]).forEach((room) => {
      const [lx, lz] = SHOWFLAT_ROOMS[room];
      rooms[room] = new THREE.Vector3(lx + off.x, eye, lz + off.z);
    });
    const worldBox = box.clone().translate(off);
    return { offset: off, walkMeshes: walk, eyeY: eye, terrace: terraceV, roomWorld: rooms, worldBox };
  }, [gltf, anchor]);

  // Materials dedupe + per-material merge (once per cached scene).
  const gl = useThree((st) => st.gl);
  useEffect(() => {
    prepareShowFlat(gltf.scene);
    markShadowsDirty(gl);
  }, [gltf, gl]);

  // Publish the flat's world bounds so the building can be cut open around it.
  useEffect(() => {
    onBounds?.(worldBox);
    return () => onBounds?.(null);
  }, [worldBox, onBounds]);

  const handleApi = useCallback(() => {
    if (rigRef.current) onApi(rigRef.current);
  }, [onApi]);
  // The rig mounts in the same commit; publish its API after paint.
  useEffect(() => {
    handleApi();
  }, [handleApi]);

  return (
    <>
      <group position={offset}>
        <primitive object={gltf.scene} />
        {/* Warm 2700 K interior fill (no shadows): the evening-lamp warmth of the
            Blender renders, so oak, brass and cream fabrics never sink into
            cold grey corners. Living + kitchen, and a softer bedroom glow. */}
        <pointLight position={[0.4, 2.45, -2.6]} color="#ffd3a3" intensity={5.5} distance={9} decay={2} />
        <pointLight position={[-1.2, 2.45, -3.9]} color="#ffd9b0" intensity={3} distance={6} decay={2} />
        <pointLight position={[1.75, 2.45, -6.6]} color="#ffc48c" intensity={2.6} distance={5} decay={2} />
        <pointLight position={[-0.8, 2.3, -6.5]} color="#ffe2c4" intensity={2} distance={4} decay={2} />
      </group>
      <PerspectiveCamera
        makeDefault
        fov={FOV}
        near={0.1}
        far={4000}
        position={flyIn.pos}
        quaternion={flyIn.quat}
      />
      <FirstPersonRig
        ref={rigRef}
        walkMeshes={walkMeshes}
        eyeY={eyeY}
        terrace={terrace}
        roomWorld={roomWorld}
      />
    </>
  );
}