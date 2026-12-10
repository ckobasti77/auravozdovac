"use client";

import { useRouter } from "next/navigation";
import { switchPath, type Locale } from "@/lib/aura/nav";

export function LangSwitcher({ locale, pathname }: { locale: Locale; pathname: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2 text-xs text-white">
      <button
        onClick={() => router.push(switchPath(pathname, "sr"))}
        className={`hover:text-[#C8956C] transition ${locale === "sr" ? "text-[#C8956C]" : ""}`}
      >
        SR
      </button>
      <span className="text-white/40">|</span>
      <button
        onClick={() => router.push(switchPath(pathname, "en"))}
        className={`hover:text-[#C8956C] transition ${locale === "en" ? "text-[#C8956C]" : ""}`}
      >
        EN
      </button>
    </div>
  );
}