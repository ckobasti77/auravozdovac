"use client";

/**
 * UnitDetailDrawer — right panel with the selected unit: status, facts,
 * generated 2D floorplan (Floorplan2D), sun-hours card with "Simuliraj sunce",
 * and actions (enquire with the unit prefilled, terrace view, PDF spec via
 * print, favorite, compare). Slides in from the right; on mobile it covers
 * the viewport.
 */
import { useState, type ReactNode } from "react";
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit } from "@/types/aura-units";
import { estimateDirectSunHours } from "@/lib/aura3d/sun";
import { SHOWFLAT_UNIT_ID } from "@/lib/aura3d/site-config";
import {
  aura3dText,
  formatArea,
  formatPrice,
  formatRooms,
  unitTitle,
} from "@/lib/aura3d/i18n";
import { Floorplan2D } from "./Floorplan2D";

interface UnitDetailDrawerProps {
  locale: Locale;
  unit: AuraUnit | null;
  open: boolean;
  onClose: () => void;
  onEnquire: (unit: AuraUnit) => void;
  onTerraceView: (unit: AuraUnit) => void;
  terraceMode: boolean;
  onBackToBuilding: () => void;
  onSimulateSun: () => void;
  sunSimulating: boolean;
  isFavorite: boolean;
  onToggleFavorite: (unit: AuraUnit) => void;
  inCompare: boolean;
  onToggleCompare: (unit: AuraUnit) => void;
  compareFull: boolean;
  onSavePdf: (unit: AuraUnit) => void;
  onEnterShowFlat: () => void;
}

const STATUS_STYLE: Record<AuraUnit["status"], string> = {
  available: "border-[#2fae7d]/50 bg-[#2fae7d]/15 text-[#7fd8b4]",
  reserved: "border-[#d9a13b]/50 bg-[#d9a13b]/15 text-[#ecc477]",
  sold: "border-[#6b6b73]/50 bg-[#6b6b73]/15 text-[#b9b9c0]",
};

export function UnitDetailDrawer({
  locale,
  unit,
  open,
  onClose,
  onEnquire,
  onTerraceView,
  terraceMode,
  onBackToBuilding,
  onSimulateSun,
  sunSimulating,
  isFavorite,
  onToggleFavorite,
  inCompare,
  onToggleCompare,
  compareFull,
  onSavePdf,
  onEnterShowFlat,
}: UnitDetailDrawerProps) {
  const t = aura3dText(locale);

  // Keep the last selected unit mounted while the panel slides out, so closing
  // never flashes an empty drawer. This is React's documented "adjusting state
  // when a prop changes" pattern: setState during render, guarded by the
  // previous-prop comparison so it converges after one extra render.
  const [lastUnit, setLastUnit] = useState<AuraUnit | null>(unit);
  const [prevUnit, setPrevUnit] = useState<AuraUnit | null>(unit);
  if (unit !== prevUnit) {
    setPrevUnit(unit);
    if (unit !== null) setLastUnit(unit);
  }
  const shown = unit ?? lastUnit;

  const hasTerraceCamera = shown !== null && shown.terraceCameraPos !== null;

  return (
    <aside
      aria-label={shown ? unitTitle(shown, t) : t.detail.unit}
      aria-hidden={!open}
      className={`absolute inset-y-0 right-0 z-40 flex w-full flex-col border-l border-white/10 bg-[#0a3332] shadow-2xl transition-[transform,visibility] duration-300 ease-out md:w-[380px] ${
        open ? "translate-x-0 visible" : "translate-x-full invisible"
      }`}
    >
      {shown && (
        <>
          {/* Header */}
          <div className="shrink-0 border-b border-white/10 px-5 pb-3 pt-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#faf6f0]/50">
                  {t.detail.unit}
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold tracking-wide text-[#C8956C]">
                  {unitTitle(shown, t)}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.detail.close}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 text-[#faf6f0]/70 transition hover:border-[#C8956C] hover:text-[#C8956C]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <span
              className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_STYLE[shown.status]}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              {t.status[shown.status]}
            </span>
          </div>

          {/* Scrollable body */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Facts */}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <Fact label={t.detail.floor} value={t.floors.label(shown.floor)} />
              <Fact label={t.detail.orientation} value={t.orientation[shown.orientation]} />
              {shown.type === "apartment" && (
                <Fact label={t.detail.structure} value={formatRooms(shown.rooms)} />
              )}
              <Fact label={t.detail.netArea} value={formatArea(shown.areaNeto)} />
              {shown.areaTerrace > 0 && (
                <Fact label={t.detail.terraceArea} value={formatArea(shown.areaTerrace)} />
              )}
              <Fact label={t.detail.totalArea} value={formatArea(shown.areaTotal)} />
              <div className="col-span-2">
                <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#faf6f0]/45">
                  {t.detail.price}
                </dt>
                <dd className="mt-0.5 text-base font-extrabold text-[#faf6f0]">
                  {shown.priceEur !== null ? formatPrice(shown.priceEur, locale) : t.detail.priceOnRequest}
                </dd>
              </div>
              {shown.hasFreeStorage && (
                <div className="col-span-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8956C]/45 bg-[#C8956C]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#C8956C]">
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="8" width="18" height="4" rx="1" />
                      <path d="M5 12v8h14v-8M12 8v12M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
                    </svg>
                    {t.detail.freeStorage}
                    <span className="font-semibold normal-case tracking-normal text-[#faf6f0]/60">
                      {t.detail.freeStorageHint}
                    </span>
                  </span>
                </div>
              )}
            </dl>

            {/* Floorplan */}
            <div className="rounded-lg border border-white/10 bg-[#f6f0e4] p-2">
              <Floorplan2D unit={shown} locale={locale} className="mx-auto w-full" />
            </div>

            {/* Sun card */}
            <div className="rounded-lg border border-white/10 bg-black/20 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#faf6f0]/50">
                {t.sun.title}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] leading-snug text-[#faf6f0]/85">
                <p>
                  <span aria-hidden>☀️</span> {t.sun.summer}:{" "}
                  <span className="font-bold text-[#C8956C]">
                    {t.sun.directHours(estimateDirectSunHours(shown.orientation, shown.floor, "summer"))}
                  </span>
                </p>
                <p>
                  <span aria-hidden>❄️</span> {t.sun.winter}:{" "}
                  <span className="font-bold text-[#C8956C]">
                    {t.sun.directHours(estimateDirectSunHours(shown.orientation, shown.floor, "winter"))}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onSimulateSun}
                disabled={sunSimulating}
                className="mt-3 w-full rounded-md border border-[#C8956C]/50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C8956C] transition hover:bg-[#C8956C]/15 disabled:cursor-wait disabled:opacity-60"
              >
                {sunSimulating ? t.sun.simulating : t.sun.simulate}
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="shrink-0 space-y-2 border-t border-white/10 px-5 py-4">
            {shown.id === SHOWFLAT_UNIT_ID && (
              <button
                type="button"
                onClick={onEnterShowFlat}
                className="mb-1 flex w-full items-center justify-center gap-2 rounded-md bg-[#C8956C] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#072d2c] transition hover:bg-[#d9a87e]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
                </svg>
                {t.showFlat.enter}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEnquire(shown)}
              className="w-full rounded-md bg-[#C8956C] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#072d2c] transition hover:bg-[#d9a87e]"
            >
              {t.detail.enquire}
            </button>
            <div className="flex gap-2">
              {hasTerraceCamera &&
                (terraceMode ? (
                  <ActionButton onClick={onBackToBuilding} className="flex-1">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 12H5M12 19l-7-7 7-7" />
                    </svg>
                    {t.detail.backToBuilding}
                  </ActionButton>
                ) : (
                  <ActionButton onClick={() => onTerraceView(shown)} className="flex-1">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                    {t.detail.terraceView}
                  </ActionButton>
                ))}
              <ActionButton onClick={() => onSavePdf(shown)} className="flex-1">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                </svg>
                {t.detail.savePdf}
              </ActionButton>
            </div>
            <div className="flex gap-2">
              <ActionButton
                onClick={() => onToggleFavorite(shown)}
                active={isFavorite}
                className="flex-1"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
                {isFavorite ? t.detail.favoriteRemove : t.detail.favoriteAdd}
              </ActionButton>
              <ActionButton
                onClick={() => onToggleCompare(shown)}
                active={inCompare}
                disabled={!inCompare && compareFull}
                className="flex-1"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m3 6 3.5-3L10 6M14 6l3.5-3L21 6M6.5 3v18M17.5 3v18M3 6h18M5 12l-2 4h4l-2-4ZM19 12l-2 4h4l-2-4Z" />
                </svg>
                {inCompare ? t.detail.compareRemove : t.detail.compareAdd}
              </ActionButton>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#faf6f0]/45">{label}</dt>
      <dd className="mt-0.5 font-semibold text-[#faf6f0]">{value}</dd>
    </div>
  );
}

function ActionButton({
  onClick,
  active,
  disabled,
  className,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? "border-[#C8956C] bg-[#C8956C]/20 text-[#C8956C]"
          : "border-white/15 text-[#faf6f0]/80 hover:border-[#C8956C]/60 hover:text-[#C8956C]"
      } ${className ?? ""}`}
    >
      {children}
    </button>
  );
}