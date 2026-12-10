# Aura Voždovac — Prva faza: 3D Blueprint (Pregled)

Formalna mašina: [`aura-building-spec.json`](./aura-building-spec.json) (71 stanova + 4 lokala, sve kote, paleta).
Ovaj fajl je čitljivi pregled. Izvori: reference u `public/sites/auravozdovac/images/`, `docs/design-references/stanovi-desktop-full.png`, `docs/research/auravozdovac/dictionary-sr.json`.

**Koordinatni sistem:** Z gore. Ishodište = zapadni ugao glavnog trakta na liniji ulične fasade (X=0, Y=0, Z=0 = PR potplod). Ulična fasada (Vojvode Stepe) = **S** (Y=0), dvorišna = **N** (Y=13.5), istok glavnog trakta = **E**, zapadno krilo = **W**. Nivo ulice = −1.20 (dvorišni plato +1.20 iznad ulice).

## 1. Realne proporcije (m)

| Element | Dimenzija |
|---|---|
| Glavni trakt (X × Y) | 34.20 × 13.50 |
| Zapadno tamno krilo (X × Y) | 9.00 × 19.50 (Y −6.0 → 13.5; viri 6.0 m ka ulici — L-gabarit sa mape) |
| Ukupna dužina | 43.20 |
| Visina PR | 4.00 |
| Tipski spratovi 1–5 | 3.05 svaki |
| 6. povučeni sprat | 3.10 |
| 7. penthouse sprat | 3.20 |
| Krov + parapet | 25.55 → 26.30 |
| Krilo | PR + 6 spratova (krov na 22.35, parapet 22.85) |
| Povlačenje 6.–7. sprata | 2.5 m sa dvorišne, 1.6 m sa ulične strane |

## 2. STROGO PRAVILO RAVNIH PLOČA

Svaka ploča je axis-aligned horizontalna kutija; vrh ploče = potplod (FFL) sprata ispod. Bez nagiba, bez konvergencije, bez rotacije. Debljina ploče 0.25.

| Nivo | zMin | zMax | Visina |
|---|---|---|---|
| PR | 0.00 | 4.00 | 4.00 |
| 1 | 4.00 | 7.05 | 3.05 |
| 2 | 7.05 | 10.10 | 3.05 |
| 3 | 10.10 | 13.15 | 3.05 |
| 4 | 13.15 | 16.20 | 3.05 |
| 5 | 16.20 | 19.25 | 3.05 |
| 6 | 19.25 | 22.35 | 3.10 |
| 7 | 22.35 | 25.55 | 3.20 |

Ploče: S0 −0.25→0.00 · S1 3.80→4.00 · S2 6.80→7.05 · S3 9.85→10.10 · S4 12.90→13.15 · S5 16.00→16.20 · S6 19.00→19.25 · S7 22.10→22.35 · krov 25.55→25.80 · parapet →26.30.

## 3. Fasade po travejima

**Ulična (S) i dvorišna (N):** modul 2.85 m × 12 baya (X: 0…34.2); bay 7 = jezgro (slepo, reza 0.4 m). Ulično: nepar = prozorski bay (A: staklo 2.2×2.4, antracit ramovi, kutija roletni), paran = uvučena lođa (B: uvlačenje 1.3 m, staklena ograda 1.1 m + tanki antracit profil, hrastove letvice na zaporno strani). Dvorište: fazni pomak (paran = A, nepar = B). PR: antracit, uvlačenje 0.25, vitrini u modulu 2.85.
**Hrastove akcentne trake:** X=0 (spoj sa krilom) i X=34.2 (istok), širina 0.45, PR–5.
**Krilo (W):** antracit alubond, probijeni prozori 1.2×1.6, 2 kolone × 6 redova na severnoj i zapadnoj licu; ulično lice 2 kolone; drvena letvena traka na uglu X=0.
**Povučeni spratovi 6–7:** zidovi antracit, terase N (2.5 m) + S (1.6 m) na 19.25 i 22.35, staklene ograde na linijama fasada; čelične pergole (antracit) 19.25→22.10 i 22.35→25.20, stubovi 0.12² @2.85, glavne grede 0.30 dubine @5.7, letve 0.05×0.20 @0.45; drvena (hrastova) pergola nad garažnom rampom X −9→−3, Y 16→26, vrh Z 3.80.

## 4. PBR paleta

| Materijal | Hex | Rough | Metal | Napomena |
|---|---|---|---|---|
| Travertin ploče 1.40×0.70 | #D9C8AA (fuga #B4A183) | 0.75 | 0 | fugni razmak 12 mm, dubina 10 mm |
| Antracit malter (PR, 6.–7.) | #3A3B3D | 0.85 | 0 | mat |
| Antracit alubond (krilo) | #333537 | 0.45 | 0.55 | |
| Hrastove letvice 0.05×0.07 @0.10 | #B9895B | 0.60 | 0 | lođe, trake, pergola rampe, klupe |
| Antracit alu (ramovi, roletne, ograde, čelik) | #2E3033 | 0.50 | 0.30 | |
| Staklo prozora | #9FB4BC | 0.05 | 0 | transmission 0.90; topla unutrašnjost #FFD9A0 |
| Staklo ograda | #EAF2EF | 0.00 | 0 | transmission 1.00, kaljeno 10 mm |
| Dvorični pločnik 0.60×0.40 | #C9C4BA | 0.80 | 0 | lane bond |
| Svetiljke (emissive slot) | #FFD9A0 | — | — | emission 5 |

## 5. Mapa stanova (71) i lokala (4)

Shema ID: `A-<sprat><nn>`, `L-01…L-04`. Bay→X: bay *i* = ((i−1)·2.85) → i·2.85.

| Sprat | Stanovi | Raspored (bay opsezi) |
|---|---|---|
| 1–5 (×11) | A-101…A-511 | bayovi 1–6 i 8–12, po 1 stan/bay; orijentacije SW,S,S,S,S,S (Z) / SE,N,N,NE,E (I) |
| 6 (9) | A-601…A-609 | (1–2)NW, 3 S, 4 S, 5 S, 6 N, 8 SE, 9 N, (10–11)NE, 12 E |
| 7 (7) | A-701…A-707 | (1–2)W, (3–4)SW, 5 S, 6 NW, (8–9)N, (10–11)NE, 12 E |

Struktura 1.0–4.0 (1–4 sobe): zapadni bayovi 1.0–3.0, istočni 2.0–4.0; 6. sprat ×1.25, 7. ×1.5 površine. bbox svakog stana (xMin…zMax) u JSON-u; stanovi 6–7 uključuju terase u bbox (Y 1.6→13.5).

**Lokali (PR, Z 0→3.80):** L-01 bay 1–2, 210 m², S · L-02 bay 9, 95 m², SE · L-03 bay 5, 77.5 m², S · L-04 bay 6–8 dvorište, 607 m², N.

## Verifikacija u Blenderu (nakon modelovanja)

1. `measure bounds` na svakoj ploči: zMax tačno po tabeli §2.
2. Broj klikabilnih stanova = 71, lokala = 4; ID unikatni.
3. `look` kamera S/N/E/W + 3/4: alternacija A/B bayova, drvene trake na X=0/34.2, krilo viri ka ulici.