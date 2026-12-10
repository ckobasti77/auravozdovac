/**
 * sun.ts — self-contained Belgrade sun simulation for the Aura Voždovac viewer.
 *
 * Pure computation only (suncalc + this module's palette). No network, no React,
 * no three.js — colors are plain hex strings the lighting component feeds to
 * THREE.Color. The viewer never calls a sun API; everything here is deterministic.
 *
 * Conventions:
 *  - Azimuth: degrees clockwise from north (0=N, 90=E, 180=S, 270=W) — suncalc's native frame.
 *  - Elevation (altitude): degrees above the horizon, apparent (refraction-corrected).
 *  - Context frame direction: +X east, +Y up, −Z north (matches the exported GLB).
 *    The direction TOWARD the sun for (az, el) is
 *        d = [ cos(el)·sin(az),  sin(el),  −cos(el)·cos(az) ]   (unit length).
 *    A surface with normal n is directly lit when dot(n, d) > 0.
 *  - Belgrade wall-clock hour → UTC instant uses an exact millisecond offset
 *    (Date.UTC truncates fractional hours, so 8.5 would silently become 8).
 */
import { getPosition, getTimes, type SunTimes } from "suncalc";
import { SITE_CONFIG } from "./site-config";
import type { UnitOrientation } from "@/types/aura-units";

export type Vec3 = [number, number, number];

const RAD = Math.PI / 180;
const { lat: LAT, lng: LNG } = SITE_CONFIG.parcelCenter;
/** Fixed year so the simulated sun path is identical on every load. */
const SUN_YEAR = 2026;

// ---------------------------------------------------------------------------
// Seasons
// ---------------------------------------------------------------------------

export type SeasonPreset = "winter" | "equinox" | "summer";

export interface SeasonDef {
  id: SeasonPreset;
  /** Serbian UI label (the site copy is Serbian). */
  label: string;
  /** 0-based month index + day for the fixed reference date. */
  month: number;
  day: number;
  /** Hours east of UTC on the reference date (Serbia: CET +1, CEST +2). */
  utcOffsetHours: number;
}

export const SEASONS: SeasonDef[] = [
  { id: "winter", label: "Zima · 21. dec", month: 11, day: 21, utcOffsetHours: 1 },
  { id: "equinox", label: "Prolleće · 21. mart", month: 2, day: 21, utcOffsetHours: 1 },
  { id: "summer", label: "Leto · 21. jun", month: 5, day: 21, utcOffsetHours: 2 },
];

/** Default scene: a golden winter morning (el ≈ 9.8°) — long shadows, warm raking light. */
export const SUN_DEFAULTS = { season: "winter" as SeasonPreset, time: 8.5 };

export function getSeasonDef(id: SeasonPreset): SeasonDef {
  return SEASONS.find((s) => s.id === id) ?? SEASONS[0];
}

/**
 * Convert a Belgrade wall-clock hour (fractional, e.g. 8.5 = 08:30) on a season's
 * reference date to a UTC instant. Exact to the millisecond — avoids Date.UTC's
 * fractional-hour truncation.
 */
function localToUtc(season: SeasonDef, hour: number): Date {
  const midnightUtc = Date.UTC(SUN_YEAR, season.month, season.day, 0, 0, 0, 0);
  return new Date(midnightUtc + (hour - season.utcOffsetHours) * 3_600_000);
}

/** Format a fractional hour as "HH:MM" (Belgrade wall clock). */
export function formatBelgradeTime(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Sun state
// ---------------------------------------------------------------------------

export interface SunState {
  season: SeasonPreset;
  /** Wall-clock hour the state was evaluated at. */
  time: number;
  /** "HH:MM" Belgrade wall clock. */
  timeLabel: string;
  /** The UTC instant evaluated. */
  utc: Date;
  /** Degrees clockwise from north. */
  azimuthDeg: number;
  /** Degrees above the horizon. */
  elevationDeg: number;
  /** Unit direction TOWARD the sun in the context frame (+X east, +Y up, −Z north). */
  direction: Vec3;
}

/** Unit direction toward the sun for an (azimuth, elevation) pair, context frame. */
export function azimuthElevationToDirection(azimuthDeg: number, elevationDeg: number): Vec3 {
  const az = azimuthDeg * RAD;
  const el = elevationDeg * RAD;
  const cosEl = Math.cos(el);
  return [cosEl * Math.sin(az), Math.sin(el), -cosEl * Math.cos(az)];
}

/** Sun position + direction for a season and wall-clock hour. */
export function getSunState(season: SeasonPreset, time: number): SunState {
  const def = getSeasonDef(season);
  const utc = localToUtc(def, time);
  const { azimuth, altitude } = getPosition(utc, LAT, LNG);
  return {
    season,
    time,
    timeLabel: formatBelgradeTime(time),
    utc,
    azimuthDeg: azimuth,
    elevationDeg: altitude,
    direction: azimuthElevationToDirection(azimuth, altitude),
  };
}

// ---------------------------------------------------------------------------
// Atmosphere palette (elevation-keyed)
// ---------------------------------------------------------------------------

export interface Atmosphere {
  /** Sky / background color (hex). */
  sky: string;
  /** Fog color (hex) — the horizon haze. */
  fog: string;
  /** Direct sun color (hex). */
  sunColor: string;
  /** Directional light intensity. */
  sunIntensity: number;
  /** Hemisphere sky color (hex). */
  hemiSky: string;
  /** Hemisphere ground color (hex). */
  hemiGround: string;
  /** Hemisphere light intensity. */
  hemiIntensity: number;
  /** Fog near distance (world units). */
  fogNear: number;
  /** Fog far distance (world units). */
  fogFar: number;
}

interface AtmosphereKeyframe extends Atmosphere {
  el: number;
}

/**
 * Elevation-keyed palette: night → twilight → sunrise → golden morning → morning
 * → day → high sun. The el=8 keyframe is the golden look the default (winter
 * 08:30, el ≈ 9.8°) lands on. Interpolated piecewise-linearly by elevation.
 */
const ATMOSPHERE_KEYS: AtmosphereKeyframe[] = [
  { el: -8, sky: "#0b1020", fog: "#0e1424", sunColor: "#333344", sunIntensity: 0.0, hemiSky: "#141a2e", hemiGround: "#080a10", hemiIntensity: 0.18, fogNear: 200, fogFar: 650 },
  { el: -2, sky: "#1a2340", fog: "#2a2a44", sunColor: "#66554a", sunIntensity: 0.1, hemiSky: "#2a3352", hemiGround: "#10121c", hemiIntensity: 0.28, fogNear: 200, fogFar: 700 },
  { el: 2, sky: "#4a4468", fog: "#8a6a72", sunColor: "#ff8a4a", sunIntensity: 0.9, hemiSky: "#5a5478", hemiGround: "#2a2226", hemiIntensity: 0.42, fogNear: 200, fogFar: 750 },
  { el: 8, sky: "#7a82a8", fog: "#d8b898", sunColor: "#ffb45e", sunIntensity: 1.7, hemiSky: "#8a92b8", hemiGround: "#4a4238", hemiIntensity: 0.55, fogNear: 200, fogFar: 800 },
  { el: 16, sky: "#93aacf", fog: "#d6d8dc", sunColor: "#ffe4c0", sunIntensity: 2.3, hemiSky: "#a2b6d8", hemiGround: "#5a5648", hemiIntensity: 0.7, fogNear: 200, fogFar: 850 },
  { el: 30, sky: "#a6c4ec", fog: "#dae2ea", sunColor: "#fff6e8", sunIntensity: 2.9, hemiSky: "#b6ccec", hemiGround: "#666254", hemiIntensity: 0.85, fogNear: 200, fogFar: 900 },
  { el: 50, sky: "#a2c2ee", fog: "#dee6ee", sunColor: "#ffffff", sunIntensity: 3.2, hemiSky: "#bcd2f0", hemiGround: "#6e6a5c", hemiIntensity: 0.92, fogNear: 200, fogFar: 900 },
  { el: 72, sky: "#9cbcee", fog: "#e2e8f0", sunColor: "#fffdf5", sunIntensity: 3.4, hemiSky: "#c2d8f2", hemiGround: "#726e60", hemiIntensity: 0.98, fogNear: 200, fogFar: 900 },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function hexToRgb(hex: string): Vec3 {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (clamp(r) << 16) | (clamp(g) << 8) | clamp(b)).toString(16).slice(1)}`;
}

function lerpHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}

/** Interpolate the atmosphere palette for a sun elevation (degrees). */
export function getAtmosphere(elevationDeg: number): Atmosphere {
  const keys = ATMOSPHERE_KEYS;
  // Clamp to the keyframe range; the endpoints fall out as t=0 / t=1 interpolation.
  const el = Math.max(keys[0].el, Math.min(keys[keys.length - 1].el, elevationDeg));
  // Find the bracketing pair.
  let i = 0;
  while (i < keys.length - 2 && el > keys[i + 1].el) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = (el - a.el) / (b.el - a.el);
  return {
    sky: lerpHex(a.sky, b.sky, t),
    fog: lerpHex(a.fog, b.fog, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, t),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    fogNear: lerp(a.fogNear, b.fogNear, t),
    fogFar: lerp(a.fogFar, b.fogFar, t),
  };
}

// ---------------------------------------------------------------------------
// Direct-sun-hour estimate per unit orientation / floor
// ---------------------------------------------------------------------------

/** Native (unrotated) facade bearing per orientation, degrees clockwise from north. */
export const ORIENTATION_BEARING: Record<UnitOrientation, number> = {
  N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315,
};

/** Memoized base sun-hours (orientation × season) — the sun path, floor-independent. */
const baseHoursCache = new Map<string, number>();

/** Sunrise/sunset UTC instants for a season (null-safe). */
function seasonDayTimes(season: SeasonPreset): { sunrise: number; sunset: number } | null {
  const def = getSeasonDef(season);
  const ref = localToUtc(def, 12);
  const times: SunTimes = getTimes(ref, LAT, LNG);
  const sunrise = times.sunrise;
  const sunset = times.sunset;
  if (times.alwaysDown || sunrise == null || sunset == null) return null;
  return { sunrise: sunrise.getTime(), sunset: sunset.getTime() };
}

/**
 * Base direct-sun hours for a facade orientation in a season: sample sunrise →
 * sunset every 5 minutes and count the samples where the sunlight component along
 * the facade normal, cos(el)·cos(Δaz), exceeds 0.05 (Δaz = facade bearing − sun azimuth).
 */
function computeBaseSunHours(facadeBearingDeg: number, season: SeasonPreset): number {
  const day = seasonDayTimes(season);
  if (!day) return 0;
  const STEP_MS = 5 * 60_000;
  let count = 0;
  for (let t = day.sunrise; t <= day.sunset; t += STEP_MS) {
    const { azimuth, altitude } = getPosition(new Date(t), LAT, LNG);
    const deltaAz = (facadeBearingDeg - azimuth) * RAD;
    if (Math.cos(altitude * RAD) * Math.cos(deltaAz) > 0.05) count++;
  }
  return (count * STEP_MS) / 3_600_000;
}

/**
 * Estimated direct-sun hours for a unit's orientation on a given floor, in a season.
 * The real facade bearing is the native orientation bearing de-rotated by the
 * building's world rotation; lower floors are shaded by the surrounding context
 * via an obstruction factor (floor 0 → 0.58, floor 7 → 1.0).
 */
export function estimateDirectSunHours(orientation: UnitOrientation, floor: number, season: SeasonPreset): number {
  const nativeBearing = ORIENTATION_BEARING[orientation] ?? 0;
  const facadeBearing = nativeBearing - SITE_CONFIG.buildingRotationDeg;
  const key = `${orientation}|${season}`;
  let base = baseHoursCache.get(key);
  if (base === undefined) {
    base = computeBaseSunHours(facadeBearing, season);
    baseHoursCache.set(key, base);
  }
  const f = Math.max(0, Math.min(7, floor));
  const obstruction = 1 - 0.42 * Math.pow(1 - f / 7, 1.6);
  return Math.round(base * obstruction * 10) / 10;
}