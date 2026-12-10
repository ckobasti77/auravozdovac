/**
 * i18n.ts — SR/EN dictionary for the Aura Voždovac interactive 3D viewer.
 *
 * Pure data + tiny formatters. The site chrome (header, enquire form, nav)
 * keeps using lib/aura/dictionary; everything the 3D viewer adds lives here.
 */
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit, RoomCount, UnitOrientation, UnitStatus } from "@/types/aura-units";

export type ViewerTab = "all" | "favorites" | "compare";
export type SortKey = "floor" | "area" | "price";

const sr = {
  tabs: {
    all: "Sve jedinice",
    favorites: "Favoriti",
    compare: "Uporedi",
  },
  filters: {
    title: "Filteri i jedinice",
    type: "Tip",
    typeAll: "Sve",
    typeApartment: "Stanovi",
    typeCommercial: "Poslovni prostor",
    structure: "Struktura (sobe)",
    area: "Kvadratura",
    availableOnly: "Samo dostupni",
    showColors: "Prikaži boje u 3D",
    sort: "Sortiranje",
    sortFloor: "Sprat",
    sortArea: "Kvadratura",
    sortPrice: "Cena",
    reset: "Poništi filtere",
    results: (n: number) => (n === 1 ? "1 jedinica" : `${n} jedinica`),
    noResults: "Nema jedinica za zadate filtere.",
  },
  status: {
    available: "Dostupan",
    reserved: "Rezervisan",
    sold: "Prodat",
  } as Record<UnitStatus, string>,
  floors: {
    all: "SVI",
    ground: "PR",
    label: (floor: number) => (floor === 0 ? "Prizemlje" : `Sprat ${floor}`),
  },
  scene: {
    loading: "Učitavanje 3D modela",
    loadingHint: "Aura Voždovac — Gostivarska 32",
    tooltipArea: "kvadratura",
    clickForDetails: "Klikni za detalje",
    terraceHint: "Prevucite za pogled okolo — Gostivarska, Vojvode Stepe i sunce.",
  },
  showFlat: {
    badge: "OGLEDNI STAN · UĐI",
    enter: "Uđi u ogledni stan",
    exit: "Izađi na zgradu",
    hint: "Prevucite za pogled · klikni pod za hod · WASD / strelice",
    rooms: {
      living: "Dnevna soba",
      kitchen: "Kuhinja",
      bedroom: "Spavaća soba",
      bathroom: "Kupatilo",
      terrace: "Terasa",
    },
  },
  detail: {
    unit: "Jedinica",
    apartment: "Stan",
    commercial: "Poslovni prostor",
    floor: "Sprat",
    orientation: "Orijentacija",
    structure: "Struktura",
    netArea: "Neto površina",
    terraceArea: "Lođa / terasa",
    totalArea: "Ukupno",
    price: "Cena",
    priceOnRequest: "Cena na upit",
    freeStorage: "Gratis ostava",
    freeStorageHint: "Uz kupovinu stanova ≥ 65 m²",
    enquire: "Pošalji upit za stan",
    terraceView: "Pogled sa terase",
    backToBuilding: "Nazad na zgradu",
    savePdf: "Sačuvaj PDF specifikaciju",
    favoriteAdd: "Sačuvaj u favorite",
    favoriteRemove: "Ukloni iz favorita",
    compareAdd: "Uporedi",
    compareRemove: "Ukloni iz poređenja",
    close: "Zatvori",
  },
  sun: {
    title: "Osvetljenost i sunce",
    summer: "Leto",
    winter: "Zima",
    directHours: (h: number) => `${h.toFixed(1).replace(".", ",")} h direktnog sunca`,
    simulate: "Simuliraj sunce",
    simulating: "Simulacija u toku…",
    timeOfDay: "Doba dana",
    season: "Doba godine",
    seasonWinter: "Zima",
    seasonSpring: "Proleće",
    seasonSummer: "Leto",
  },
  presets: {
    street: "Ulica",
    courtyard: "Dvorište",
    bird: "Ptičja perspektiva",
    birdShort: "Ptičja",
  },
  phases: {
    faza2: "Faza 2",
    faza3: "Faza 3",
    soon: "uskoro",
  },
  compare: {
    empty: "Dodajte jedinice poređenjem (⚖️) — maksimalno 3.",
    max: "Maksimalno 3 jedinice za poređenje.",
    remove: "Ukloni",
  },
  favoritesEmpty: "Označite jedinice srcem (❤️) da bi se pojavile ovde.",
  rooms: {
    living: "Dnevni boravak + kuhinja",
    bedroom: "Spavaća soba",
    bedroom2: "Spavaća soba 2",
    bedroom3: "Spavaća soba 3",
    bathroom: "Kupatilo",
    hall: "Hodnik",
    loggia: "Lođa",
    terrace: "Terasa",
    commercialSpace: "Poslovni prostor",
    wc: "Sanitarni čvor",
  } as Record<string, string>,
  orientation: {
    N: "Sever",
    NE: "Severoistok",
    E: "Istok",
    SE: "Jugoistok",
    S: "Jug",
    SW: "Jugozapad",
    W: "Zapad",
    NW: "Severozapad",
  } as Record<UnitOrientation, string>,
  pdf: {
    title: "Specifikacija jedinice",
    project: "AURA VOŽDOVAC — PRVA FAZA",
    location: "Gostivarska 32, Voždovac, Beograd",
    generated: "Generisano",
    disclaimer:
      "Tlocrt je šematski, u razmeri. Konačna kvadratura i raspored podležu ugovoru. Cena nije obavezujuća ponuda.",
  },
  misc: {
    openPanel: "Jedinice i filteri",
    closePanel: "Zatvori panel",
    openMenu: "Otvori meni",
  },
};

const en: typeof sr = {
  tabs: {
    all: "All units",
    favorites: "Favorites",
    compare: "Compare",
  },
  filters: {
    title: "Filters & units",
    type: "Type",
    typeAll: "All",
    typeApartment: "Apartments",
    typeCommercial: "Commercial space",
    structure: "Structure (rooms)",
    area: "Area",
    availableOnly: "Available only",
    showColors: "Show availability colors in 3D",
    sort: "Sort",
    sortFloor: "Floor",
    sortArea: "Area",
    sortPrice: "Price",
    reset: "Reset filters",
    results: (n: number) => (n === 1 ? "1 unit" : `${n} units`),
    noResults: "No units match the filters.",
  },
  status: {
    available: "Available",
    reserved: "Reserved",
    sold: "Sold",
  },
  floors: {
    all: "ALL",
    ground: "GF",
    label: (floor: number) => (floor === 0 ? "Ground floor" : `Floor ${floor}`),
  },
  scene: {
    loading: "Loading the 3D model",
    loadingHint: "Aura Voždovac — Gostivarska 32",
    tooltipArea: "area",
    clickForDetails: "Click for details",
    terraceHint: "Drag to look around — Gostivarska, Vojvode Stepe and the sun.",
  },
  showFlat: {
    badge: "SHOW FLAT · ENTER",
    enter: "Enter the show flat",
    exit: "Back to the building",
    hint: "Drag to look · click the floor to walk · WASD / arrows",
    rooms: {
      living: "Living room",
      kitchen: "Kitchen",
      bedroom: "Bedroom",
      bathroom: "Bathroom",
      terrace: "Terrace",
    },
  },
  detail: {
    unit: "Unit",
    apartment: "Apartment",
    commercial: "Commercial space",
    floor: "Floor",
    orientation: "Orientation",
    structure: "Structure",
    netArea: "Net area",
    terraceArea: "Loggia / terrace",
    totalArea: "Total",
    price: "Price",
    priceOnRequest: "Price on request",
    freeStorage: "Free storage room",
    freeStorageHint: "With purchases of units ≥ 65 m²",
    enquire: "Enquire about this unit",
    terraceView: "View from the terrace",
    backToBuilding: "Back to the building",
    savePdf: "Save PDF specification",
    favoriteAdd: "Save to favorites",
    favoriteRemove: "Remove from favorites",
    compareAdd: "Compare",
    compareRemove: "Remove from comparison",
    close: "Close",
  },
  sun: {
    title: "Daylight & sun",
    summer: "Summer",
    winter: "Winter",
    directHours: (h: number) => `${h.toFixed(1)} h of direct sun`,
    simulate: "Simulate sun",
    simulating: "Simulating…",
    timeOfDay: "Time of day",
    season: "Season",
    seasonWinter: "Winter",
    seasonSpring: "Spring",
    seasonSummer: "Summer",
  },
  presets: {
    street: "Street",
    courtyard: "Courtyard",
    bird: "Bird's-eye view",
    birdShort: "Aerial",
  },
  phases: {
    faza2: "Phase 2",
    faza3: "Phase 3",
    soon: "coming soon",
  },
  compare: {
    empty: "Add units to compare (⚖️) — up to 3.",
    max: "Maximum 3 units to compare.",
    remove: "Remove",
  },
  favoritesEmpty: "Mark units with a heart (❤️) to see them here.",
  rooms: {
    living: "Living room + kitchen",
    bedroom: "Bedroom",
    bedroom2: "Bedroom 2",
    bedroom3: "Bedroom 3",
    bathroom: "Bathroom",
    hall: "Hallway",
    loggia: "Loggia",
    terrace: "Terrace",
    commercialSpace: "Commercial space",
    wc: "WC",
  },
  orientation: {
    N: "North",
    NE: "Northeast",
    E: "East",
    SE: "Southeast",
    S: "South",
    SW: "Southwest",
    W: "West",
    NW: "Northwest",
  },
  pdf: {
    title: "Unit specification",
    project: "AURA VOŽDOVAC — PHASE 1",
    location: "Gostivarska 32, Voždovac, Belgrade",
    generated: "Generated",
    disclaimer:
      "The floor plan is schematic, to scale. Final areas and layout are subject to contract. Price is not a binding offer.",
  },
  misc: {
    openPanel: "Units & filters",
    closePanel: "Close panel",
    openMenu: "Open menu",
  },
};

export type Aura3dText = typeof sr;

export function aura3dText(locale: Locale): Aura3dText {
  return locale === "en" ? en : sr;
}

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

const nfEurSr = new Intl.NumberFormat("sr-RS", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const nfEurEn = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const nfArea = new Intl.NumberFormat("sr-RS", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "100.500 €" (sr) / "€100,500" (en). */
export function formatPrice(priceEur: number | null, locale: Locale): string {
  if (priceEur == null) return "—";
  return (locale === "en" ? nfEurEn : nfEurSr).format(priceEur);
}

/** "34,0 m²" — one decimal, Serbian grouping. */
export function formatArea(areaM2: number): string {
  return `${nfArea.format(areaM2)} m²`;
}

/** Room-count label as used by the spec ("1.0", "2.5", …). */
export function formatRooms(rooms: RoomCount): string {
  return rooms.toFixed(1);
}

export function unitTitle(unit: AuraUnit, t: Aura3dText): string {
  return unit.type === "commercial" ? `${t.detail.commercial} ${unit.id}` : `${t.detail.apartment} ${unit.id}`;
}