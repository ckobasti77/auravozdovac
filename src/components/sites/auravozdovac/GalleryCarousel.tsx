"use client";

import { useState } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import { gallerySlides } from "@/lib/aura/gallery";
import type { Locale } from "@/lib/aura/nav";

const PAGE_SIZE = 3;
const ASPECTS = ["aspect-4/5", "aspect-3/4", "aspect-4/5"];
const GRADIENTS = [
  "linear-gradient(160deg, #072d2c, #094545 40%, #072d2c)",
  "linear-gradient(190deg, #072d2c, #094545 40%, #072d2c)",
  "linear-gradient(220deg, #072d2c, #094545 40%, #072d2c)",
];

/**
 * "Doživi Auru kroz slike" carousel — 18 slides shown 3-at-a-time in 6 pages,
 * staggered aspect ratios and gradient backdrops per slot, caption overlays,
 * round arrow buttons and 6 pill dots. Ported from the source markup; page
 * changes re-key the grid with a fade (source uses framer-motion transitions).
 */
export function GalleryCarousel({ locale }: { locale: Locale }) {
  const d = dictionary[locale].gallery;
  const [page, setPage] = useState(0);
  const pages = Math.ceil(gallerySlides.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const visible = gallerySlides.slice(start, start + PAGE_SIZE);

  return (
    <div>
      <div className="relative">
        <div
          key={page}
          className="flex gap-4 items-start select-none transition-all duration-300 grid sm:grid-cols-3 overflow-x-visible animate-in fade-in duration-500"
        >
          {visible.map((slide, pos) => (
            <div
              key={slide.key}
              className={`relative overflow-hidden transition-all duration-600 group shrink-0 ${ASPECTS[pos]}`}
            >
              <div
                className="absolute inset-0 transition-transform duration-600 group-hover:scale-105 cursor-zoom-in"
                style={{ background: GRADIENTS[pos] }}
              >
                <img
                  src={slide.src}
                  alt={d.images[slide.key].alt}
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  className="object-cover absolute inset-0 w-full h-full"
                />
              </div>
              <div className="absolute bottom-0 left-0 right-0 p-5 pb-3.5 bg-linear-to-t from-[rgba(26,10,0,0.65)] to-transparent">
                <span className="text-xs font-semibold text-[rgba(245,237,227,0.85)] tracking-[3px] uppercase">
                  {d.images[slide.key].label}
                </span>
              </div>
            </div>
          ))}
        </div>
        <button
          aria-label={d.prev}
          onClick={() => setPage((p) => (p + 1) % pages)}
          className="text-white absolute -left-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#072d2c] border-none cursor-pointer flex items-center justify-center shadow-lg transition-colors duration-200 hover:bg-[#C8956C]"
        >
          ‹
        </button>
        <button
          aria-label={d.next}
          onClick={() => setPage((p) => (p - 1 + pages) % pages)}
          className="text-white absolute -right-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#072d2c] border-none cursor-pointer flex items-center justify-center shadow-lg transition-colors duration-200 hover:bg-[#C8956C]"
        >
          ›
        </button>
      </div>
      <div className="flex justify-center gap-2.5 mt-9">
        {Array.from({ length: pages }, (_, i) => (
          <button
            key={i}
            aria-label={String(i + 1)}
            onClick={() => setPage(i)}
            className={`h-2.5 rounded transition-all duration-300 cursor-pointer border-none p-0 ${
              i === page ? "w-7 bg-[#C8956C]" : "w-2.5 bg-[#d4b8a0]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}