# Aura Voždovac — web 3D QA (`/stanovi`, `/en/apartments`)

Headless Chrome (puppeteer-core, GPU) protiv `npm run dev`, 1440×900 desktop i 390×844 mobile.
Rezultat: **28/28 provera prolazi**, konzola čista (0 grešaka, 0 warninga, 0 × 404) na SR, EN i mobile.

## Kadrovi

| # | Fajl | Šta prikazuje |
|---|------|---------------|
| 1 | `01-hero-gostivarska-0830.png` | Početni pogled: Gostivarska 32, novi default **Proleće 21. mart 09:15** (sunce ≈ 34° JI, osvetljava fasadu ka Gostivarskoj). Ime fajla zadržano po zadatku. |
| 2 | `02-unit-selected-2dplan.png` | Klik u 3D na A-405 (4. sprat): bakarni volumen + kontura, desni drawer, 2D tlocrt. |
| 3 | `03-floor-isolation.png` | 5. sprat preko vertikalnog birača (SVI, PR, 7…1): ceo sprat u bakarnoj traci. |
| 4 | `04-terrace-view.png` | „Pogled sa terase“ A-405 ka Gostivarskoj — ograda lođe u kadru, bez bakarne kutije. |
| 5 | `05-showflat-interior.png` | Ogledni stan A-504: dnevna soba i terasa, zgrada isečena samo oko stana. |
| 6 | `06-golden-hour-1730.png` | Leto 17:30 (topli kasni popodnevni ton) + Faza 2 i Faza 3. |
| 7 | `07-mobile-390x844.png` | Mobilni: cela zgrada u kadru, kontrole u 2 reda. |

## Performanse (`renderer.info.render.calls`, jedan frame)

| Pogled | Draw calls | Trouglovi |
|--------|-----------:|----------:|
| Hero (ulica) | 34 | 481 k |
| Izolacija sprata | 34 | 481 k |
| Zlatni sat + Faze | 38 | 481 k |
| Ogledni stan, dnevna soba | 78 | 617 k |
| Ogledni stan, dolazak na terasu | 109 | 639 k |

Pre: zgrada je imala 218 zasebnih mesh-eva + 75 providnih kutija + senke svaki frame (≈ 300+ poziva).
Ogledni stan ima ~80 jedinstvenih materijala sa baked lightmapama (emissive), pa ostaje iznad 80 samo kada je ceo stan u kadru.

- `aura-vozdovac.glb` 2.13 MB
- `aura-showflat.glb` 2.63 MB — **lazy**: 0 zahteva pri učitavanju stranice, 1 zahtev tek na klik „Ogledni stan · uđi“.

## Funkcionalne provere

3D hover tooltip · 3D klik → drawer · 2D SVG tlocrt · Enquire modal sa ID-jem stana (+ Escape) · PDF print (spec sheet sa ID-jem) ·
poređenje (3 stana) · filteri: tip, sobe, „samo dostupni“, kvadratura, reset · birač spratova · pogled sa terase bez bakarne kutije ·
lazy showflat + svih 5 soba · zlatni sat · EN lokalizacija · bez preklapanja UI-ja (desktop hero, drawer, ogledni stan, EN, mobile).
