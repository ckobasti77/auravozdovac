"use client";

/**
 * PdfSpecSheet — A4 print template for "Sačuvaj PDF specifikaciju".
 * Rendered (hidden on screen) by the page when the user asks for the PDF;
 * the viewer root carries print:hidden so only this sheet reaches paper.
 */
import type { Locale } from "@/lib/aura/nav";
import type { AuraUnit } from "@/types/aura-units";
import {
  aura3dText,
  formatArea,
  formatPrice,
  formatRooms,
  unitTitle,
} from "@/lib/aura3d/i18n";
import { Floorplan2D } from "./Floorplan2D";

export function PdfSpecSheet({ unit, locale }: { unit: AuraUnit; locale: Locale }) {
  const t = aura3dText(locale);
  const generated = new Date().toLocaleDateString(locale === "sr" ? "sr-RS" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const rows: Array<[string, string]> = [
    [t.detail.unit, unitTitle(unit, t)],
    [t.detail.floor, t.floors.label(unit.floor)],
    [t.detail.orientation, t.orientation[unit.orientation]],
    ...(unit.type === "apartment"
      ? ([
          [t.detail.structure, formatRooms(unit.rooms)],
        ] as Array<[string, string]>)
      : []),
    [t.detail.netArea, formatArea(unit.areaNeto)],
    ...(unit.areaTerrace > 0
      ? ([
          [t.detail.terraceArea, formatArea(unit.areaTerrace)],
        ] as Array<[string, string]>)
      : []),
    [t.detail.totalArea, formatArea(unit.areaTotal)],
    [t.detail.price, unit.priceEur !== null ? formatPrice(unit.priceEur, locale) : t.detail.priceOnRequest],
    ...(unit.hasFreeStorage
      ? ([
          [t.detail.freeStorage, t.detail.freeStorageHint],
        ] as Array<[string, string]>)
      : []),
  ];

  return (
    <div
      className="hidden bg-white p-10 text-[#1b3a3a] print:block"
      style={{ fontFamily: "Nunito, Arial, sans-serif" }}
    >
      {/* Letterhead */}
      <div className="flex items-center justify-between border-b-2 border-[#C8956C] pb-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sites/auravozdovac/images/aura-logo.svg" alt="Aura Voždovac" className="h-14 w-auto" />
        <div className="text-right">
          <p className="text-sm font-extrabold tracking-[0.18em]">{t.pdf.project}</p>
          <p className="mt-0.5 text-xs text-[#1b3a3a]/70">{t.pdf.location}</p>
        </div>
      </div>

      {/* Unit heading */}
      <h1 className="mt-7 text-2xl font-extrabold tracking-wide text-[#072d2c]">
        {t.pdf.title} — {unit.id}
      </h1>

      {/* Facts */}
      <table className="mt-5 w-full border-collapse text-sm">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-[#1b3a3a]/15">
              <th className="w-2/5 py-2 pr-4 text-left text-xs font-bold uppercase tracking-wider text-[#1b3a3a]/60">
                {label}
              </th>
              <td className="py-2 font-semibold">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Floorplan */}
      <div className="mt-7">
        <Floorplan2D unit={unit} locale={locale} className="mx-auto w-full max-w-[150mm]" />
      </div>

      {/* Footer */}
      <p className="mt-8 border-t border-[#1b3a3a]/20 pt-3 text-[10px] leading-relaxed text-[#1b3a3a]/60">
        {t.pdf.generated}: {generated}. {t.pdf.disclaimer}
      </p>
    </div>
  );
}