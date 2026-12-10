"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import { IMG, homeHref, navLinks, type Locale } from "@/lib/aura/nav";
import { EnquireModal } from "./EnquireModal";
import { LangSwitcher } from "./LangSwitcher";
import { MobileDrawer } from "./MobileDrawer";

/**
 * Header used only on the /stanovi (apartments viewer) pages.
 * The source animates it in on mount (framer-motion: y -40px, opacity 0 -> 1,
 * 0.6s ease-out); replicated with a mounted-state CSS transition.
 * Note: the source bar is `md:hidden` with an inner `hidden md:flex` nav —
 * reproduced as-is, quirks included.
 */
export function ViewerHeader({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const d = dictionary[locale];

  useEffect(() => {
    if (menuOpen || modalOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [menuOpen, modalOpen]);

  return (
    <>
      <header className="w-full bg-[#072d2c] animate-[aura-header-in_0.6s_ease-out]">
        <div className="max-w-7xl mx-auto px-2 h-14 md:h-12 md:hidden flex items-center justify-between">
          <Link className="flex items-center" href={homeHref(locale)}>
            <img src={`${IMG}/aura-logo.svg`} alt="Aura Logo" className="h-28 md:h-30 w-auto" />
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            {navLinks.map((l) => {
              const link = locale === "en" ? l.en : l.sr;
              return (
                <Link
                  key={link.href}
                  className="text-white text-[14px] md:text-[12px] tracking-widest uppercase hover:text-[#C8956C] transition"
                  href={link.href}
                >
                  {link.label}
                </Link>
              );
            })}
            <LangSwitcher locale={locale} pathname={pathname} />
            <button
              onClick={() => setModalOpen(true)}
              className="ml-4 px-5 py-2 bg-[#C8956C] text-[#1A0A00] text-[14px] md:text-[10px] font-semibold tracking-widest uppercase hover:bg-[#b8845c] hover:text-white transition"
            >
              {d.enquireForm.submit}
            </button>
          </nav>
          <button
            className="md:hidden flex flex-col justify-center gap-1.5 w-10 h-10"
            aria-label={locale === "en" ? "Open menu" : "Otvori meni"}
            onClick={() => setMenuOpen(true)}
          >
            <span className="h-[2px] bg-white transition w-4" />
            <span className="h-[2px] bg-white transition w-4" />
            <span className="h-[2px] bg-white transition w-4" />
          </button>
        </div>
      </header>
      <MobileDrawer
        locale={locale}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onCta={() => setModalOpen(true)}
        breakpoint="md"
      />
      <EnquireModal open={modalOpen} onClose={() => setModalOpen(false)} locale={locale} />
    </>
  );
}