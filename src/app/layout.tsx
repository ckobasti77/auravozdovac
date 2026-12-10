import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://auravozdovac.rs"),
  title: "Aura Voždovac | Novogradnja na Trošarini, Beograd",
  description:
    "Novogradnja Aura Voždovac na Trošarini u Beogradu – stanovi, garaža, ostave i moderna infrastruktura. Idealno za život i investiciju.",
  openGraph: {
    title: "Aura Voždovac | Novogradnja na Trošarini",
    description:
      "Savremeni stanovi na Voždovcu – Trošarina, Beograd. Idealno za život i investiciju.",
    url: "https://auravozdovac.rs",
    siteName: "Aura Voždovac",
    locale: "sr_RS",
    type: "website",
    images: [
      {
        url: "/sites/auravozdovac/og-image.png",
        width: 1200,
        height: 630,
        alt: "Aura Voždovac",
      },
    ],
  },
  authors: [{ name: "Onreman", url: "https://onreman.com" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="sr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        {/* Cloudflare Turnstile — same sitekey as the source site. The widget is
            rendered by the forms when available; submission is not gated on it
            in this clone (see docs/research/auravozdovac/page-brief.md). */}
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}