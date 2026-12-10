"use client";

/**
 * FilterSidebar — the viewer's left panel: tabs (Sve / Favoriti / Uporedi),
 * filters (tip, struktura, dvosmerni opseg kvadrature, dostupnost, boje u 3D),
 * sortiranje i lista jedinica. Desktop: collapsible overlay panel; mobile:
 * bottom sheet. Cards drive selection/hover in the 3D scene; heart and scale
 * buttons manage favorites (persisted) and compare (max 3).
 */
import { useMemo, type ReactNode } from "react";
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit, RoomCount } from "@/types/aura-units";
import {
  aura3dText,
  formatArea,
  formatPrice,
  formatRooms,
  type SortKey,
  type ViewerTab,
} from "@/lib/aura3d/i18n";

export interface UnitFilters {
  type: "all" | "apartment" | "commercial";
  structures: RoomCount[];
  areaMin: number;
  areaMax: number;
  availableOnly: boolean;
}

export const STRUCTURE_CHIPS: RoomCount[] = [1, 1.5, 2, 2.5, 3, 4];

const STATUS_DOT: Record<AuraUnit["status"], string> = {
  available: "bg-[#2fae7d]",
  reserved: "bg-[#d9a13b]",
  sold: "bg-[#6b6b73]",
};

interface FilterSidebarProps {
  locale: Locale;
  /** Filtered + sorted units for the active tab. */
  visibleUnits: AuraUnit[];
  totalCount: number;
  tab: ViewerTab;
  onTabChange: (tab: ViewerTab) => void;
  filters: UnitFilters;
  onFiltersChange: (patch: Partial<UnitFilters>) => void;
  sortKey: SortKey;
  onSortChange: (key: SortKey) => void;
  onReset: () => void;
  /** [min, max] of areaTotal across the catalog — the slider bounds. */
  areaBounds: [number, number];
  selectedId: string | null;
  onSelect: (id: string) => void;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  compare: string[];
  onToggleCompare: (id: string) => void;
  availabilityColors: boolean;
  onAvailabilityColorsChange: (value: boolean) => void;
  sheetOpen: boolean;
  panelOpen: boolean;
  onClose: () => void;
}

export function FilterSidebar({
  locale,
  visibleUnits,
  totalCount,
  tab,
  onTabChange,
  filters,
  onFiltersChange,
  sortKey,
  onSortChange,
  onReset,
  areaBounds,
  selectedId,
  onSelect,
  hoveredId,
  onHover,
  favorites,
  onToggleFavorite,
  compare,
  onToggleCompare,
  availabilityColors,
  onAvailabilityColorsChange,
  sheetOpen,
  panelOpen,
  onClose,
}: FilterSidebarProps) {
  const t = aura3dText(locale);

  const [areaMin, areaMax] = areaBounds;
  const minPct = ((filters.areaMin - areaMin) / (areaMax - areaMin)) * 100;
  const maxPct = ((filters.areaMax - areaMin) / (areaMax - areaMin)) * 100;

  const tabs = useMemo(
    () => [
      { id: "all" as const, label: t.tabs.all, count: totalCount },
      { id: "favorites" as const, label: t.tabs.favorites, count: favorites.size },
      { id: "compare" as const, label: t.tabs.compare, count: compare.length },
    ],
    [t, totalCount, favorites.size, compare.length],
  );

  const emptyMessage =
    tab === "favorites" ? t.favoritesEmpty : tab === "compare" ? t.compare.empty : t.filters.noResults;

  return (
    <aside
      aria-label={t.filters.title}
      className={`fixed inset-x-0 bottom-0 z-40 flex max-h-[65dvh] flex-col rounded-t-2xl border-t border-white/10 bg-[#0a3332] shadow-2xl transition-[transform,visibility] duration-300 ease-out md:absolute md:inset-y-0 md:left-0 md:right-auto md:w-[340px] md:max-h-none md:rounded-none md:border-t-0 md:border-r ${
        `${sheetOpen ? "translate-y-0" : "translate-y-full"} md:translate-y-0 ${panelOpen ? "md:translate-x-0" : "md:-translate-x-full"} ${sheetOpen ? "visible" : "invisible"} ${panelOpen ? "md:visible" : "md:invisible"}`
      }`}
    >
      {/* Header + tabs */}
      <div className="shrink-0 border-b border-white/10 px-4 pb-3 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-[0.18em] text-[#faf6f0]">
            {t.filters.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.misc.closePanel}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-[#faf6f0]/70 transition hover:border-[#C8956C] hover:text-[#C8956C]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="mt-3 flex gap-1.5" role="tablist" aria-label={t.tabs.all}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                tab === item.id
                  ? "bg-[#C8956C] text-[#072d2c]"
                  : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60 hover:text-[#faf6f0]"
              }`}
            >
              {item.label}
              <span className="ml-1 opacity-70">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable body: filters (all tab) + unit list */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {tab === "all" && (
          <div className="mb-4 space-y-4 rounded-lg border border-white/10 bg-black/20 p-3">
            {/* Type */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#faf6f0]/50">
                {t.filters.type}
              </p>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: "all", label: t.filters.typeAll },
                    { id: "apartment", label: t.filters.typeApartment },
                    { id: "commercial", label: t.filters.typeCommercial },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={filters.type === opt.id}
                    onClick={() => onFiltersChange({ type: opt.id })}
                    className={`flex-1 rounded-md px-1.5 py-1 text-[10px] font-bold uppercase tracking-wide transition ${
                      filters.type === opt.id
                        ? "bg-[#C8956C] text-[#072d2c]"
                        : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Structure */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#faf6f0]/50">
                {t.filters.structure}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STRUCTURE_CHIPS.map((rooms) => {
                  const active = filters.structures.includes(rooms);
                  return (
                    <button
                      key={rooms}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onFiltersChange({
                          structures: active
                            ? filters.structures.filter((r) => r !== rooms)
                            : [...filters.structures, rooms],
                        })
                      }
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? "bg-[#C8956C] text-[#072d2c]"
                          : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
                      }`}
                    >
                      {formatRooms(rooms)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Area range */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#faf6f0]/50">
                  {t.filters.area}
                </p>
                <p className="text-[11px] font-semibold text-[#C8956C]">
                  {filters.areaMin} – {filters.areaMax} m²
                </p>
              </div>
              <div className="relative h-7">
                <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-white/15" />
                <div
                  className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-[#C8956C]"
                  style={{ left: `${minPct}%`, width: `${Math.max(0, maxPct - minPct)}%` }}
                />
                <input
                  type="range"
                  className="aura-dual-range absolute inset-0"
                  min={areaMin}
                  max={areaMax}
                  step={5}
                  value={filters.areaMin}
                  aria-label={`${t.filters.area} — min`}
                  onChange={(e) =>
                    onFiltersChange({ areaMin: Math.min(Number(e.target.value), filters.areaMax) })
                  }
                />
                <input
                  type="range"
                  className="aura-dual-range absolute inset-0"
                  min={areaMin}
                  max={areaMax}
                  step={5}
                  value={filters.areaMax}
                  aria-label={`${t.filters.area} — max`}
                  onChange={(e) =>
                    onFiltersChange({ areaMax: Math.max(Number(e.target.value), filters.areaMin) })
                  }
                />
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2">
              <SwitchToggle
                label={t.filters.availableOnly}
                checked={filters.availableOnly}
                onChange={(v) => onFiltersChange({ availableOnly: v })}
              />
            </div>

            {/* Sort + reset */}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-full text-[10px] font-bold uppercase tracking-[0.2em] text-[#faf6f0]/50">
                  {t.filters.sort}
                </span>
                {(
                  [
                    { id: "floor" as const, label: t.filters.sortFloor },
                    { id: "area" as const, label: t.filters.sortArea },
                    { id: "price" as const, label: t.filters.sortPrice },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={sortKey === opt.id}
                    onClick={() => onSortChange(opt.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase transition ${
                      sortKey === opt.id
                        ? "bg-[#C8956C] text-[#072d2c]"
                        : "border border-white/15 text-[#faf6f0]/70 hover:border-[#C8956C]/60"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onReset}
                className="ml-auto whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-[#faf6f0]/50 underline-offset-2 transition hover:text-[#C8956C] hover:underline"
              >
                {t.filters.reset}
              </button>
            </div>
          </div>
        )}

        {/* Availability colors live here on every tab — they change the 3D look */}
        <div className="mb-3">
          <SwitchToggle
            label={t.filters.showColors}
            checked={availabilityColors}
            onChange={onAvailabilityColorsChange}
          />
        </div>

        {/* Results */}
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#faf6f0]/50">
          {t.filters.results(visibleUnits.length)}
        </p>

        {visibleUnits.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/15 p-4 text-center text-xs text-[#faf6f0]/60">
            {emptyMessage}
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleUnits.map((unit) => (
              <li key={unit.id}>
                <UnitCard
                  unit={unit}
                  locale={locale}
                  selected={unit.id === selectedId}
                  hovered={unit.id === hoveredId}
                  isFavorite={favorites.has(unit.id)}
                  inCompare={compare.includes(unit.id)}
                  compareFull={compare.length >= 3}
                  onSelect={onSelect}
                  onHover={onHover}
                  onToggleFavorite={onToggleFavorite}
                  onToggleCompare={onToggleCompare}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function SwitchToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="text-xs font-semibold text-[#faf6f0]/85">{label}</span>
      <span className="relative inline-flex">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="h-5 w-9 rounded-full bg-white/15 transition peer-checked:bg-[#C8956C] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C8956C]" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[#faf6f0] transition peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function UnitCard({
  unit,
  locale,
  selected,
  hovered,
  isFavorite,
  inCompare,
  compareFull,
  onSelect,
  onHover,
  onToggleFavorite,
  onToggleCompare,
}: {
  unit: AuraUnit;
  locale: Locale;
  selected: boolean;
  hovered: boolean;
  isFavorite: boolean;
  inCompare: boolean;
  compareFull: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onToggleFavorite: (id: string) => void;
  onToggleCompare: (id: string) => void;
}) {
  const t = aura3dText(locale);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(unit.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(unit.id);
        }
      }}
      onMouseEnter={() => onHover(unit.id)}
      onMouseLeave={() => onHover(null)}
      className={`cursor-pointer rounded-lg border p-3 transition ${
        selected
          ? "border-[#C8956C] bg-[#C8956C]/15"
          : hovered
            ? "border-[#C8956C]/60 bg-white/5"
            : "border-white/10 bg-white/[0.03] hover:border-[#C8956C]/40"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-extrabold tracking-wider text-[#C8956C]">{unit.id}</span>
          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[unit.status]}`} aria-hidden />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#faf6f0]/55">
            {t.status[unit.status]}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <IconToggle
            label={isFavorite ? t.detail.favoriteRemove : t.detail.favoriteAdd}
            active={isFavorite}
            onClick={() => onToggleFavorite(unit.id)}
          >
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </IconToggle>
          <IconToggle
            label={inCompare ? t.detail.compareRemove : t.detail.compareAdd}
            active={inCompare}
            disabled={!inCompare && compareFull}
            onClick={() => onToggleCompare(unit.id)}
          >
            <path d="m3 6 3.5-3L10 6M14 6l3.5-3L21 6M6.5 3v18M17.5 3v18M3 6h18M5 12l-2 4h4l-2-4ZM19 12l-2 4h4l-2-4Z" />
          </IconToggle>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#faf6f0]/75">
        <span>{t.floors.label(unit.floor)}</span>
        {unit.type === "apartment" && (
          <>
            <span aria-hidden>·</span>
            <span>{formatRooms(unit.rooms)}</span>
          </>
        )}
        <span aria-hidden>·</span>
        <span>{formatArea(unit.areaNeto)}</span>
        {unit.areaTerrace > 0 && (
          <>
            <span aria-hidden>+</span>
            <span className="text-[#C8956C]/90">{formatArea(unit.areaTerrace)}</span>
          </>
        )}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#faf6f0]">
          {unit.priceEur !== null ? formatPrice(unit.priceEur, locale) : t.detail.priceOnRequest}
        </span>
        {unit.hasFreeStorage && (
          <span className="rounded-full border border-[#C8956C]/40 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#C8956C]">
            {t.detail.freeStorage}
          </span>
        )}
      </div>
    </div>
  );
}

function IconToggle({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`flex h-7 w-7 items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-35 ${
        active
          ? "border-[#C8956C] bg-[#C8956C]/20 text-[#C8956C]"
          : "border-white/15 text-[#faf6f0]/60 hover:border-[#C8956C]/60 hover:text-[#C8956C]"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}