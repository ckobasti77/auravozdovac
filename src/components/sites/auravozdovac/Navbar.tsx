"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import { IMG, homeHref, navLinks, type Locale } from "@/lib/aura/nav";
import { EnquireModal } from "./EnquireModal";
import { LangSwitcher } from "./LangSwitcher";
import { MobileDrawer } from "./MobileDrawer";

export function Navbar({ locale }: { locale: Locale }) {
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
      <nav className="fixed top-0 left-0 right-0 z-50 transition-all duration-300 backdrop-blur-md bg-[#072d2c]">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <Link className="flex items-center" href={homeHref(locale)}>
            <img src={`${IMG}/aura-logo.svg`} alt="Aura Logo" className="w-44 h-auto" />
          </Link>
          <div className="hidden lg:flex items-center gap-9">
            {navLinks.map((l) => {
              const link = locale === "en" ? l.en : l.sr;
              return (
                <Link
                  key={link.href}
                  className="text-white text-xs font-medium tracking-widest uppercase hover:text-[#C8956C] transition-colors"
                  href={link.href}
                >
                  {link.label}
                </Link>
              );
            })}
            <LangSwitcher locale={locale} pathname={pathname} />
            <button
              onClick={() => setModalOpen(true)}
              className="bg-[#C8956C] text-[#1A0A00] uppercase text-xs font-semibold px-6 py-2 tracking-widest hover:bg-[#b8845c] hover:text-white transition"
            >
              {d.enquireForm.submit}
            </button>
          </div>
          <button
            className="lg:hidden flex flex-col gap-1 p-2 z-[90]"
            aria-label={locale === "en" ? "Open menu" : "Otvori meni"}
            onClick={() => setMenuOpen(true)}
          >
            <span className="block w-6 h-0.5 bg-white transition" />
            <span className="block w-6 h-0.5 bg-white transition" />
            <span className="block w-6 h-0.5 bg-white transition" />
          </button>
        </div>
      </nav>
      <MobileDrawer
        locale={locale}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onCta={() => setModalOpen(true)}
        breakpoint="lg"
      />
      <EnquireModal open={modalOpen} onClose={() => setModalOpen(false)} locale={locale} />
    </>
  );
}