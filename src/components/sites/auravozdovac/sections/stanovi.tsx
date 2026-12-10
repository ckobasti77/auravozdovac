"use client";

/**
 * /stanovi (and /en/apartments): the native interactive 3D viewer for Aura
 * Voždovac — Prva faza. Replaces the old external Lumiere iframe with a
 * modular system under viewer3d/:
 *   - AuraBuildingScene (dynamic, ssr:false): GLB + per-unit raycast states,
 *     sun + Gostivarska 32 OSM context, camera rig (unit / floor / preset / terrace)
 *   - FilterSidebar: tabs, filters, sort, unit cards (favorites persisted)
 *   - UnitDetailDrawer: unit facts, 2D floorplan, sun card, actions
 *   - SunAndViewBar: time of day, season, camera presets, Faza 2/3
 *   - PdfSpecSheet: A4 print template for "Sačuvaj PDF specifikaciju"
 * This component owns all viewer state and wires the panels together.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Locale } from "@/lib/aura/nav";
import unitsData from "@/data/aura-units.json";
import type { AuraUnit } from "@/types/aura-units";
import { SUN_DEFAULTS, type SeasonPreset } from "@/lib/aura3d/sun";
import type { CameraPresetId } from "@/lib/aura3d/camera";
import { aura3dText, type SortKey, type ViewerTab } from "@/lib/aura3d/i18n";
import { ViewerHeader } from "../ViewerHeader";
import { WhatsAppFloat } from "../WhatsAppFloat";
import { EnquireModal } from "../EnquireModal";
import { FilterSidebar, type UnitFilters } from "../viewer3d/FilterSidebar";
import { UnitDetailDrawer } from "../viewer3d/UnitDetailDrawer";
import { SunAndViewBar } from "../viewer3d/SunAndViewBar";
import { PdfSpecSheet } from "../viewer3d/PdfSpecSheet";
import type { FocusRequest } from "../viewer3d/AuraBuildingScene";

const AuraBuildingScene = dynamic(() => import("../viewer3d/AuraBuildingScene"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#072d2c]" />,
});

const UNITS = unitsData.units as AuraUnit[];
const FAVORITES_KEY = "aura3d-favorites";
const COMPARE_MAX = 3;

// Favorites persistence store — useSyncExternalStore keeps SSR/hydration
// consistent (the server snapshot is empty) and avoids setState-in-effect.
const EMPTY_FAVORITES = new Set<string>();
const getServerFavorites = () => EMPTY_FAVORITES;
let favoritesCache: Set<string> | null = null;
const favoritesListeners = new Set<() => void>();

function readStoredFavorites(): Set<string> {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    /* storage unavailable — favorites stay in memory */
  }
  return new Set();
}

function subscribeFavorites(onStoreChange: () => void): () => void {
  favoritesListeners.add(onStoreChange);
  return () => {
    favoritesListeners.delete(onStoreChange);
  };
}

function getFavoritesSnapshot(): Set<string> {
  if (favoritesCache === null) favoritesCache = readStoredFavorites();
  return favoritesCache;
}

function writeFavorites(next: Set<string>): void {
  favoritesCache = next;
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
  } catch {
    /* storage unavailable — favorites stay in memory */
  }
  favoritesListeners.forEach((listener) => listener());
}

const AREA_BOUNDS: [number, number] = (() => {
  let min = Infinity;
  let max = -Infinity;
  for (const u of UNITS) {
    if (u.areaTotal < min) min = u.areaTotal;
    if (u.areaTotal > max) max = u.areaTotal;
  }
  return [Math.floor(min), Math.ceil(max)];
})();

const DEFAULT_FILTERS: UnitFilters = {
  type: "all",
  structures: [],
  areaMin: AREA_BOUNDS[0],
  areaMax: AREA_BOUNDS[1],
  availableOnly: false,
};

// Distributive Omit — plain Omit over a union collapses members and drops
// their per-kind properties (id/floor/preset).
type FocusRequestWithoutKey = FocusRequest extends infer U
  ? U extends { key: number }
    ? Omit<U, "key">
    : never
  : never;

export function StanoviViewer({ locale }: { locale: Locale }) {
  const t = aura3dText(locale);

  // -- viewer state ---------------------------------------------------------
  const [tab, setTab] = useState<ViewerTab>("all");
  const [filters, setFilters] = useState<UnitFilters>(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>("floor");
  const [panelOpen, setPanelOpen] = useState(true); // desktop side panel
  const [sheetOpen, setSheetOpen] = useState(false); // mobile bottom sheet
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const favorites = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getServerFavorites,
  );
  const [compare, setCompare] = useState<string[]>([]);
  const [floorFocus, setFloorFocus] = useState<number | null>(null);
  const [season, setSeason] = useState<SeasonPreset>(SUN_DEFAULTS.season);
  const [time, setTime] = useState(SUN_DEFAULTS.time);
  const [faza2, setFaza2] = useState(false);
  const [faza3, setFaza3] = useState(false);
  const [availabilityColors, setAvailabilityColors] = useState(false);
  const [terraceMode, setTerraceMode] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [showFlatActive, setShowFlatActive] = useState(false);
  const [enquireUnit, setEnquireUnit] = useState<AuraUnit | null>(null);
  const [enquireOpen, setEnquireOpen] = useState(false);
  const [pdfUnit, setPdfUnit] = useState<AuraUnit | null>(null);
  const [sunSimulating, setSunSimulating] = useState(false);

  const focusKey = useRef(0);
  const simRaf = useRef<number | null>(null);

  const drawerOpen = selectedId !== null;
  const viewInsets = useMemo(
    () => ({ left: panelOpen && !showFlatActive ? 340 : 0, right: drawerOpen && !showFlatActive ? 380 : 0 }),
    [panelOpen, drawerOpen, showFlatActive],
  );
  const selectedUnit = useMemo(
    () => UNITS.find((u) => u.id === selectedId) ?? null,
    [selectedId],
  );

  // -- effects ----------------------------------------------------------------

  // Print the spec sheet when requested; clear it once the dialog closes.
  useEffect(() => {
    if (!pdfUnit) return;
    const afterPrint = () => setPdfUnit(null);
    window.addEventListener("afterprint", afterPrint);
    const id = window.setTimeout(() => window.print(), 60);
    return () => {
      window.removeEventListener("afterprint", afterPrint);
      window.clearTimeout(id);
    };
  }, [pdfUnit]);

  // Cancel a running sun simulation on unmount.
  useEffect(
    () => () => {
      if (simRaf.current !== null) cancelAnimationFrame(simRaf.current);
    },
    [],
  );

  // -- derived lists ----------------------------------------------------------
  const filterActive =
    filters.type !== "all" ||
    filters.structures.length > 0 ||
    filters.areaMin > AREA_BOUNDS[0] ||
    filters.areaMax < AREA_BOUNDS[1] ||
    filters.availableOnly;

  const matchedIds = useMemo(() => {
    const set = new Set<string>();
    for (const u of UNITS) {
      if (tab === "favorites" && !favorites.has(u.id)) continue;
      if (tab === "compare" && !compare.includes(u.id)) continue;
      if (filters.type !== "all" && u.type !== filters.type) continue;
      if (filters.structures.length > 0 && !filters.structures.includes(u.rooms)) continue;
      if (u.areaTotal < filters.areaMin || u.areaTotal > filters.areaMax) continue;
      if (filters.availableOnly && u.status !== "available") continue;
      set.add(u.id);
    }
    return set;
  }, [tab, favorites, compare, filters]);

  const visibleUnits = useMemo(() => {
    const list = UNITS.filter((u) => matchedIds.has(u.id));
    if (sortKey === "floor") {
      list.sort((a, b) => a.floor - b.floor || a.id.localeCompare(b.id));
    } else if (sortKey === "area") {
      list.sort((a, b) => b.areaTotal - a.areaTotal || a.id.localeCompare(b.id));
    } else {
      list.sort((a, b) => (a.priceEur ?? Infinity) - (b.priceEur ?? Infinity) || a.id.localeCompare(b.id));
    }
    return list;
  }, [matchedIds, sortKey]);

  // -- callbacks ----------------------------------------------------------------
  const pushFocus = useCallback((req: FocusRequestWithoutKey) => {
    focusKey.current += 1;
    // The spread keeps the discriminant; the key forces re-triggering on
    // repeated requests for the same target.
    setFocusRequest({ ...req, key: focusKey.current } as FocusRequest);
  }, []);

  const handleSelectUnit = useCallback(
    (id: string) => {
      setSelectedId(id);
      pushFocus({ kind: "unit", id });
    },
    [pushFocus],
  );

  const handleCloseDrawer = useCallback(() => {
    setSelectedId(null);
    if (terraceMode) {
      setTerraceMode(false);
      pushFocus({ kind: "orbit" });
    }
  }, [terraceMode, pushFocus]);

  const handleFloor = useCallback(
    (floor: number | null) => {
      setFloorFocus(floor);
      pushFocus(floor === null ? { kind: "orbit" } : { kind: "floor", floor });
    },
    [pushFocus],
  );

  const handlePreset = useCallback(
    (preset: CameraPresetId) => {
      setTerraceMode(false);
      pushFocus({ kind: "preset", preset });
    },
    [pushFocus],
  );

  const handleTerraceView = useCallback(
    (unit: AuraUnit) => {
      setTerraceMode(true);
      pushFocus({ kind: "terrace", id: unit.id });
    },
    [pushFocus],
  );

  const handleBackToBuilding = useCallback(() => {
    setTerraceMode(false);
    pushFocus({ kind: "orbit" });
  }, [pushFocus]);

  const handleEnterShowFlat = useCallback(() => {
    setShowFlatActive(true);
    setTerraceMode(false);
    setSelectedId(null);
  }, []);

  const handleExitShowFlat = useCallback(() => {
    setShowFlatActive(false);
    pushFocus({ kind: "orbit" });
  }, [pushFocus]);

  const handleEnquire = useCallback((unit: AuraUnit) => {
    setEnquireUnit(unit);
    setEnquireOpen(true);
  }, []);

  const handleEnquireClose = useCallback(() => setEnquireOpen(false), []);

  const handleSavePdf = useCallback((unit: AuraUnit) => setPdfUnit(unit), []);

  const toggleFavorite = useCallback((id: string) => {
    const next = new Set(getFavoritesSnapshot());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    writeFavorites(next);
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompare((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= COMPARE_MAX) return prev;
      return [...prev, id];
    });
  }, []);

  // Panel/sheet open & close know the viewport only at click time — no
  // render-phase window access, no mount effects.
  const handlePanelClose = useCallback(() => {
    if (window.innerWidth < 768) setSheetOpen(false);
    else setPanelOpen(false);
  }, []);

  const handlePanelOpen = useCallback(() => {
    if (window.innerWidth < 768) setSheetOpen(true);
    else setPanelOpen(true);
  }, []);

  const handleFiltersChange = useCallback((patch: Partial<UnitFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => setFilters(DEFAULT_FILTERS), []);

  const handleTimeChange = useCallback((value: number) => {
    if (simRaf.current !== null) {
      cancelAnimationFrame(simRaf.current);
      simRaf.current = null;
      setSunSimulating(false);
    }
    setTime(value);
  }, []);

  const handleSimulateSun = useCallback(() => {
    if (simRaf.current !== null) cancelAnimationFrame(simRaf.current);
    setSunSimulating(true);
    const from = 7;
    const to = 19;
    const duration = 8000;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setTime(from + (to - from) * p);
      if (p < 1) {
        simRaf.current = requestAnimationFrame(step);
      } else {
        simRaf.current = null;
        setSunSimulating(false);
      }
    };
    simRaf.current = requestAnimationFrame(step);
  }, []);

  // -- render -------------------------------------------------------------------
  const otherLocaleHref = locale === "en" ? "/stanovi" : "/en/apartments";
  const otherLang = locale === "en" ? "SR" : "EN";
  const floatBtn =
    "w-9 h-9 flex items-center justify-center bg-[#072d2c] border border-white/20 rounded-md text-white shadow-lg hover:text-[#C8956C] hover:border-[#C8956C] transition";

  const floorOptions: Array<{ value: number | null; label: string }> = [
    { value: null, label: t.floors.all },
    { value: 0, label: t.floors.ground },
    { value: 7, label: "7" },
    { value: 6, label: "6" },
    { value: 5, label: "5" },
    { value: 4, label: "4" },
    { value: 3, label: "3" },
    { value: 2, label: "2" },
    { value: 1, label: "1" },
  ];

  return (
    <>
      <div
        className="flex flex-col bg-[#072d2c] print:hidden"
        style={{ height: "100dvh", maxHeight: "100dvh", overflow: "hidden" }}
      >
        <ViewerHeader locale={locale} />
        <main className="relative w-full min-h-0 flex-1 overflow-hidden">
          <AuraBuildingScene
            locale={locale}
            units={UNITS}
            matchedIds={matchedIds}
            filterActive={filterActive}
            floorFocus={floorFocus}
            selectedId={selectedId}
            hoveredId={hoveredId}
            availabilityColors={availabilityColors}
            season={season}
            time={time}
            faza2={faza2}
            faza3={faza3}
            terraceMode={terraceMode}
            focusRequest={focusRequest}
            onHoverUnit={setHoveredId}
            onSelectUnit={handleSelectUnit}
            showFlatActive={showFlatActive}
            onEnterShowFlat={handleEnterShowFlat}
            onExitShowFlat={handleExitShowFlat}
            viewInsets={viewInsets}
          />

          {/* Floor focus rail — desktop: vertical, right of the sidebar */}
          {!showFlatActive && (
          <div
            className={`absolute top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1 transition-[left] duration-300 md:flex ${
              panelOpen ? "left-[352px]" : "left-3"
            }`}
          >
            {floorOptions.map((opt) => (
              <button
                key={opt.label}
                type="button"
                aria-pressed={floorFocus === opt.value}
                onClick={() => handleFloor(opt.value)}
                className={`h-8 w-9 rounded-md border text-[10px] font-bold uppercase tracking-wide backdrop-blur transition ${
                  floorFocus === opt.value
                    ? "border-[#C8956C] bg-[#C8956C] text-[#072d2c]"
                    : "border-white/15 bg-[#072d2c]/85 text-[#faf6f0]/75 hover:border-[#C8956C]/60 hover:text-[#C8956C]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          )}

          {/* Floor focus strip — mobile: horizontal chips on top */}
          {!terraceMode && !showFlatActive && (
            <div className="absolute inset-x-0 top-[54px] z-30 flex justify-center gap-1 md:hidden">
              {floorOptions.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={floorFocus === opt.value}
                  onClick={() => handleFloor(opt.value)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-bold backdrop-blur transition ${
                    floorFocus === opt.value
                      ? "border-[#C8956C] bg-[#C8956C] text-[#072d2c]"
                      : "border-white/15 bg-[#072d2c]/85 text-[#faf6f0]/75"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Sidebar toggle — mobile (shown while the bottom sheet is closed) */}
          {!sheetOpen && !showFlatActive && (
            <button
              type="button"
              onClick={handlePanelOpen}
              className="absolute left-3 top-3 z-30 flex items-center gap-2 rounded-md border border-white/15 bg-[#072d2c]/90 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#faf6f0] backdrop-blur transition hover:border-[#C8956C] hover:text-[#C8956C] md:hidden"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
              </svg>
              {t.misc.openPanel}
            </button>
          )}

          {/* Sidebar toggle — desktop (shown while the panel is collapsed) */}
          {!panelOpen && !showFlatActive && (
            <button
              type="button"
              onClick={handlePanelOpen}
              className="absolute left-3 top-3 z-30 hidden items-center gap-2 rounded-md border border-white/15 bg-[#072d2c]/90 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#faf6f0] backdrop-blur transition hover:border-[#C8956C] hover:text-[#C8956C] md:flex"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
              </svg>
              {t.misc.openPanel}
            </button>
          )}

          <FilterSidebar
            locale={locale}
            visibleUnits={visibleUnits}
            totalCount={UNITS.length}
            tab={tab}
            onTabChange={setTab}
            filters={filters}
            onFiltersChange={handleFiltersChange}
            sortKey={sortKey}
            onSortChange={setSortKey}
            onReset={handleReset}
            areaBounds={AREA_BOUNDS}
            selectedId={selectedId}
            onSelect={handleSelectUnit}
            hoveredId={hoveredId}
            onHover={setHoveredId}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            compare={compare}
            onToggleCompare={toggleCompare}
            availabilityColors={availabilityColors}
            onAvailabilityColorsChange={setAvailabilityColors}
            sheetOpen={sheetOpen && !showFlatActive}
            panelOpen={panelOpen && !showFlatActive}
            onClose={handlePanelClose}
          />

          <UnitDetailDrawer
            locale={locale}
            unit={selectedUnit}
            open={drawerOpen}
            onClose={handleCloseDrawer}
            onEnquire={handleEnquire}
            onTerraceView={handleTerraceView}
            terraceMode={terraceMode}
            onBackToBuilding={handleBackToBuilding}
            onSimulateSun={handleSimulateSun}
            sunSimulating={sunSimulating}
            isFavorite={selectedUnit !== null && favorites.has(selectedUnit.id)}
            onToggleFavorite={(unit) => toggleFavorite(unit.id)}
            inCompare={selectedUnit !== null && compare.includes(selectedUnit.id)}
            onToggleCompare={(unit) => toggleCompare(unit.id)}
            compareFull={compare.length >= COMPARE_MAX}
            onSavePdf={handleSavePdf}
            onEnterShowFlat={handleEnterShowFlat}
          />

          {!showFlatActive && (
          <SunAndViewBar
            locale={locale}
            season={season}
            onSeasonChange={setSeason}
            time={time}
            onTimeChange={handleTimeChange}
            onPreset={handlePreset}
            faza2={faza2}
            faza3={faza3}
            onFaza2Change={setFaza2}
            onFaza3Change={setFaza3}
            panelOpen={panelOpen}
            drawerOpen={drawerOpen}
          />
          )}

          {/* Home + language floats — shift left when the drawer is open */}
          <div
            className={`fixed z-[80] hidden gap-2 transition-[right,bottom] duration-300 md:flex ${
              showFlatActive ? "bottom-6" : "bottom-[5px]"
            } ${drawerOpen ? "right-[392px]" : "right-3"}`}
          >
            <Link aria-label="Home" href={locale === "en" ? "/en" : "/"} className={floatBtn}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              </svg>
            </Link>
            <Link
              href={otherLocaleHref}
              className={`${floatBtn} text-xs font-semibold tracking-widest`}
              aria-label={otherLang}
            >
              {otherLang}
            </Link>
          </div>
        </main>
        <WhatsAppFloat drawerOpen={drawerOpen} />
      </div>

      {/* PDF spec sheet — the only thing that reaches the printer */}
      {pdfUnit && <PdfSpecSheet unit={pdfUnit} locale={locale} />}

      {/* Drawer's enquire instance — prefilled with the selected unit */}
      <EnquireModal
        open={enquireOpen}
        onClose={handleEnquireClose}
        locale={locale}
        apartment={enquireUnit?.id}
      />
    </>
  );
}