export type Locale = "sr" | "en";

// Nav link table extracted from the source site's nav bundle (SR <-> EN).
export const navLinks = [
  { sr: { href: "/lokacija", label: "LOKACIJA" }, en: { href: "/en/location", label: "LOCATION" } },
  { sr: { href: "/stanovi", label: "STANOVI" }, en: { href: "/en/apartments", label: "APARTMENTS" } },
  { sr: { href: "/faze", label: "FAZE" }, en: { href: "/en/phases", label: "PHASES" } },
  { sr: { href: "/o-nama", label: "O INVESTITORU" }, en: { href: "/en/about-us", label: "ABOUT US" } },
  { sr: { href: "/kontakt", label: "KONTAKT" }, en: { href: "/en/contact", label: "CONTACT" } },
] as const;

const pathSwitch: Record<string, string> = {
  "/": "/en",
  "/lokacija": "/en/location",
  "/stanovi": "/en/apartments",
  "/faze": "/en/phases",
  "/o-nama": "/en/about-us",
  "/kontakt": "/en/contact",
  "/en": "/",
  "/en/location": "/lokacija",
  "/en/apartments": "/stanovi",
  "/en/phases": "/faze",
  "/en/about-us": "/o-nama",
  "/en/contact": "/kontakt",
};

export function getLang(pathname: string): Locale {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "sr";
}

export function switchPath(pathname: string, target: Locale): string {
  if (getLang(pathname) === target) return pathname;
  const base = pathname.replace(/\/$/, "") || "/";
  return pathSwitch[base] ?? (target === "en" ? "/en" : "/");
}

export function homeHref(locale: Locale): string {
  return locale === "en" ? "/en" : "/";
}

export const IMG = "/sites/auravozdovac/images";
export const ICONS = "/sites/auravozdovac/icons";
export const VIDEO = "/sites/auravozdovac/video";
export const FONTS = "/sites/auravozdovac/fonts";