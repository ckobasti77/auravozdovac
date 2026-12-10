# Aura Voždovac — clone brief

Source: https://auravozdovac.rs (Next.js real-estate site, "Aura" project, Trošarina / Voždovac, Beograd).

## Routes (12)

| SR | EN | Notes |
| --- | --- | --- |
| `/` | `/en` | Hero video (`vozdovac-aura.mp4`), O PROJEKTU, ZAŠTO AURA? (4 photos + 3 counters), CTA banner, 18-slide gallery carousel, footer |
| `/lokacija` | `/en/location` | Hero photo + wave, TROŠARINA, map image + Google Maps link, U BLIZINI panel, 3 photo cards |
| `/stanovi` | `/en/apartments` | Full-bleed Lumiere 3D viewer iframe (`lumiere.onreman.com/view-sr/…` SR, `/view/…` EN) — real third-party embed, not faked |
| `/faze` | `/en/phases` | Video hero, 3 phase cards (2 "Uskoro"), PRVA FAZA OBUHVATA + 71 units strip, kajsija wave wrapper around 4 split sections |
| `/o-nama` | `/en/about-us` | Counters 5 / 165 / 15.000+, investor background image |
| `/kontakt` | `/en/contact` | Photo-bg hero + form, ADRESA/TELEFON/EMAIL cards |

## Design tokens

- Colors: `#072d2c` / `#1b3a3a` (dark teal), `#0d2e2c` (faze split sections), `#C8956C` (copper), `#faf6f0` cream, `#2e000b` footer maroon.
- Font: Nunito (5 woff2 subsets in `public/sites/auravozdovac/fonts/`). Source classes `font-cormorant` / `font-inter` are **undefined in the source CSS** (no @font-face, no Google Fonts link) — the source renders them with the default Nunito stack, so the clone does the same.
- WhatsApp float: `wa.me/381612030600`, fixed right, `z-[9998]` (floats above the mobile drawer, as in source).

## Deliberate deviations (disclosed)

1. **Cloudflare Turnstile widget not rendered.** The source loads `challenges.cloudflare.com/turnstile/v0/api.js` (script kept in `layout.tsx`) and keeps an empty container div in both forms. Its sitekey (`0x4AAAAAADqYIvr1g_BViJzL`) is domain-locked to auravozdovac.rs; rendering it on localhost/other domains shows a Cloudflare "Unable to connect" error box. The clone keeps the empty container divs (identical to the source SSR markup) and skips `turnstile.render()`.
2. **`react-international-phone` replaced** with a plain styled `tel` input (same classes as the source's phone input).
3. **`/registracija` and `/hvala` not implemented** — upstream serves the homepage shell for those routes (SPA fallback), so the EnquireModal shows its success message in place of a redirect.
4. **Form submissions** POST to a local `/api/contact` stub (`{ success: true }`); no email/CRM backend is wired up.
5. **EN contact page keeps Serbian literals** (heading "Zakažite privatnu prezentaciju", ADRESA/TELEFON/EMAIL labels) — the source does exactly the same.
6. **faze kajsija wave**: the source keeps the wave wrapper div open around all four split sections (verified in the live DOM: wrapper height = sum of the sections), so the absolutely-positioned copper wave pins to the wrapper's bottom edge and appears just above the footer. The clone reproduces this exact nesting.

## Assets

All under `public/sites/auravozdovac/`: `images/`, `video/` (vozdovac-aura.mp4 + aura-srpski/eng-desktop/mob.mp4), `fonts/` (5 Nunito woff2), `icons/`, `og-image.png`. Favicon: `src/app/favicon.ico`.

## Evidence

`docs/research/auravozdovac/` — dictionaries (SR/EN), gallery deck JSON, font-face CSS, source markup dumps.
`docs/design-references/` — source screenshots (`*-desktop-full.png`, `home-mobile-menu.png`, …) and clone screenshots (`clone-*.png`).