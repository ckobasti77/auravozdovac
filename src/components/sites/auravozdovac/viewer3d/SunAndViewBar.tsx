"use client";

/**
 * SunAndViewBar — compact bottom bar over the 3D scene: time-of-day slider
 * (07:00–20:00, drives the suncalc sun), season (Zima/Proleće/Leto), camera
 * presets (Ulica/Dvorište/Ptičja) and Faza 2 / Faza 3 volume toggles.
 */
import type { Locale } from "@/lib/aura/nav";
import type { SeasonPreset } from "@/lib/aura3d/sun";
import { formatBelgradeTime } from "@/lib/aura3d/sun";
import type { CameraPresetId } from "@/lib/aura3d/camera";
import { aura3dText } from "@/lib/aura3d/i18n";

interface SunAndViewBarProps {
  locale: Locale;
  season: SeasonPreset;
  onSeasonChange: (season: SeasonPreset) => void;
  time: number;
  onTimeChange: (time: number) => void;
  onPreset: (preset: CameraPresetId) => void;
  faza2: boolean;
  faza3: boolean;
  onFaza2Change: (visible: boolean) => void;
  onFaza3Change: (visible: boolean) => void;
}

const SEASON_IDS: SeasonPreset[] = ["winter", "equinox", "summer"];

export function SunAndViewBar({
  locale,
  season,
  onSeasonChange,
  time,
  onTimeChange,
  onPreset,
  faza2,
  faza3,
  onFaza2Change,
  onFaza3Change,
}: SunAndViewBarProps) {
  const t = aura3dText(locale);

  const seasonLabels: Record<SeasonPreset, string> = {
    winter: t.sun.seasonWinter,
    equinox: t.sun.seasonSpring,
    summer: t.sun.seasonSummer,
  };

  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#072d2c]/90 px-3 py-2.5 backdrop-blur-md md:px-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {/* Time of day */}
        <div className="flex items-center gap-2">
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.18em] text-[#faf6f0]/50 sm:inline">
            {t.sun.timeOfDay}
          </span>
          <input
            type="range"
            min={7}
            max={20}
            step={0.25}
            value={time}
            onChange={(e) => onTimeChange(Number(e.target.value))}
            aria-label={t.sun.timeOfDay}
            className="w-28 accent-[#C8956C] md:w-40"
          />
          <span className="w-11 text-xs font-bold tabular-nums text-[#C8956C]">
            {formatBelgradeTime(time)}
          </span>
        </div>

        {/* Season */}
        <div className="flex items-center gap-1" role="group" aria-label={t.sun.season}>
          {SEASON_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={season === id}
              onClick={() => onSeasonChange(id)}
              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition ${
                season === id
                  ? "bg-[#C8956C] text-[#072d2c]"
                  : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
              }`}
            >
              {seasonLabels[id]}
            </button>
          ))}
        </div>

        {/* Camera presets */}
        <div className="flex items-center gap-1" role="group" aria-label={t.presets.street}>
          {(
            [
              { id: "street" as const, label: t.presets.street },
              { id: "courtyard" as const, label: t.presets.courtyard },
              { id: "bird" as const, label: t.presets.bird },
            ]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPreset(p.id)}
              className="rounded-md border border-white/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#faf6f0]/70 transition hover:border-[#C8956C]/60 hover:text-[#C8956C]"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Faza volumes */}
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={faza2}
            onClick={() => onFaza2Change(!faza2)}
            className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition ${
              faza2
                ? "bg-[#C8956C] text-[#072d2c]"
                : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
            }`}
          >
            {t.phases.faza2}
          </button>
          <button
            type="button"
            aria-pressed={faza3}
            onClick={() => onFaza3Change(!faza3)}
            className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition ${
              faza3
                ? "bg-[#C8956C] text-[#072d2c]"
                : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
            }`}
          >
            {t.phases.faza3}
          </button>
        </div>
      </div>
    </div>
  );
}