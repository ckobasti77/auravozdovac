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
  { id: "equinox", label: "Proleće · 21. mart", month: 2, day: 21, utcOffsetHours: 1 },
  { id: "summer", label: "Leto · 21. jun", month: 5, day: 21, utcOffsetHours: 2 },
];

/**
 * Default scene: a clear spring morning, 21 March 09:15 (el ≈ 34.5°, az ≈ 132° SE).
 * The sun rakes across the ENE street facade on Gostivarska at ~66°, so the
 * travertine reads bright and warm while the loggias keep soft modelling shadows.
 */
export const SUN_DEFAULTS = { season: "equinox" as SeasonPreset, time: 9.25 };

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
  /** scene.environmentIntensity — sky light filling the shadows (PMREM of the sky). */
  envIntensity: number;
}

interface AtmosphereKeyframe extends Atmosphere {
  el: number;
}

/**
 * Elevation-keyed palette: night → twilight → sunrise → golden → morning → day →
 * high sun. `sky` is the zenith, `fog` the horizon haze — the sky dome blends
 * between the two and the fog uses the horizon colour, so the 500 m OSM model
 * melts into the horizon instead of ending on a cut plate. Values are tuned for
 * ACESFilmic tone mapping at exposure ≈ 1 with the sky PMREM as scene.environment.
 * Interpolated piecewise-linearly by elevation.
 */
const ATMOSPHERE_KEYS: AtmosphereKeyframe[] = [
  { el: -8, sky: "#0a1022", fog: "#1a2034", sunColor: "#333344", sunIntensity: 0.0, hemiSky: "#1a2238", hemiGround: "#0a0b10", hemiIntensity: 0.2, fogNear: 160, fogFar: 900, envIntensity: 0.12 },
  { el: -2, sky: "#243055", fog: "#7a6474", sunColor: "#7a5c4c", sunIntensity: 0.15, hemiSky: "#34406a", hemiGround: "#16141c", hemiIntensity: 0.3, fogNear: 170, fogFar: 950, envIntensity: 0.25 },
  { el: 2, sky: "#4f5c90", fog: "#e6a27c", sunColor: "#ff9a5a", sunIntensity: 1.6, hemiSky: "#6a6c98", hemiGround: "#3a2c28", hemiIntensity: 0.32, fogNear: 180, fogFar: 1000, envIntensity: 0.45 },
  { el: 8, sky: "#6f87bb", fog: "#f2c9a0", sunColor: "#ffbc7c", sunIntensity: 2.4, hemiSky: "#93a6cc", hemiGround: "#5a4a3c", hemiIntensity: 0.3, fogNear: 190, fogFar: 1050, envIntensity: 0.6 },
  { el: 16, sky: "#6f9bd2", fog: "#ecdcc8", sunColor: "#ffdcb0", sunIntensity: 2.8, hemiSky: "#a8bede", hemiGround: "#6a5e4c", hemiIntensity: 0.28, fogNear: 200, fogFar: 1100, envIntensity: 0.6 },
  { el: 30, sky: "#6a9ad6", fog: "#e3e6e6", sunColor: "#fff0dc", sunIntensity: 3.1, hemiSky: "#b4c8e6", hemiGround: "#72684f", hemiIntensity: 0.26, fogNear: 200, fogFar: 1150, envIntensity: 0.62 },
  { el: 50, sky: "#6296d6", fog: "#e2e8ee", sunColor: "#fff8ee", sunIntensity: 3.25, hemiSky: "#b8cdea", hemiGround: "#76705c", hemiIntensity: 0.24, fogNear: 200, fogFar: 1200, envIntensity: 0.64 },
  { el: 72, sky: "#5a90d4", fog: "#e0e8f0", sunColor: "#fffcf6", sunIntensity: 3.35, hemiSky: "#bcd2ee", hemiGround: "#7a7462", hemiIntensity: 0.22, fogNear: 200, fogFar: 1200, envIntensity: 0.66 },
];

/**
 * Late-day warmth: after ~16:00 the light already travels through more air
 * and reads warmer than at the same elevation in the morning. 0 → no shift,
 * 1 → full golden-hour tint. Only applied below ~40° elevation.
 */
export function lateDayWarmth(time: number, elevationDeg: number): number {
  const ramp = Math.min(1, Math.max(0, (time - 15.5) / 2));
  const low = 1 - Math.min(1, Math.max(0, (elevationDeg - 20) / 28));
  return ramp * low * (elevationDeg > -2 ? 1 : 0);
}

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

/**
 * Interpolate the atmosphere palette for a sun elevation (degrees). `warmth`
 * (0–1, see lateDayWarmth) blends the sun / horizon toward golden-hour tones.
 */
export function getAtmosphere(elevationDeg: number, warmth = 0): Atmosphere {
  const keys = ATMOSPHERE_KEYS;
  // Clamp to the keyframe range; the endpoints fall out as t=0 / t=1 interpolation.
  const el = Math.max(keys[0].el, Math.min(keys[keys.length - 1].el, elevationDeg));
  // Find the bracketing pair.
  let i = 0;
  while (i < keys.length - 2 && el > keys[i + 1].el) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = (el - a.el) / (b.el - a.el);
  const w = Math.max(0, Math.min(1, warmth));
  return {
    sky: lerpHex(lerpHex(a.sky, b.sky, t), "#7e93c4", w * 0.35),
    fog: lerpHex(lerpHex(a.fog, b.fog, t), "#f1c79a", w * 0.7),
    sunColor: lerpHex(lerpHex(a.sunColor, b.sunColor, t), "#ffb877", w * 0.75),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, t),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    fogNear: lerp(a.fogNear, b.fogNear, t),
    fogFar: lerp(a.fogFar, b.fogFar, t),
    envIntensity: lerp(a.envIntensity, b.envIntensity, t),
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