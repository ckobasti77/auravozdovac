# Aura Voždovac — Blender QA Log (Modeller + 2 Vision Judges)

Loop: max 6 rundi; staje se čim OBA sudije daju ≥ 8.0/10.
Model: `assets/blender/aura_vozdovac_v1.blend` → verzije po rundama; final: `assets/blender/aura_vozdovac_final.blend`.
Renderi: `docs/3d/renders/round-0R/` (4 QA kamere, EEVEE 1280×720).
Pravila: spratne ploče apsolutno ravne; bez teške vegetacije/ljudi; samo Principled BSDF (glTF 2.0); max 12 materijala.

---

## Round 01 — suđenje `round-01` rendera

**Judge 1 (Arhitektonska geometrija & Silueta): 7/10**

Šta radi: tačan red spratnosti (PR 0–4, 5 tipskih, 2 povučena, parapet 26.3); proporcije mase 34.2×26 m čitaju se kao na referencama; zapadno krilo kaoDistinctna tamna masa; slijepo jezgro (bay 7) čitljivo; PR staklena traka i dvorišni plato na tačnim kotama.

Ispravke (geometrija):
1. Logđe čitaju kao aplikovani paneli, ne udubljenja: produbiti svaku logđu na 1.50 m iza fasadne linije (street y=0, courtyard y=13.5) sa 0.15 m return-ovima sa sve 4 strane; zamijeniti neprozirni „spandrel" u donjem dijelu otvora ogradom od 1.10 m preko cijele širine otvora (bez krem procijepa).
2. Povučeni spratovi ne čitaju u silueti: dodati parpetnu traku 1.10 m sa shadow-revealom 0.20 m na ivicama terasa z=19.25 i z=22.35, duž x 0–34.2 (ulična terasa y 0→1.6, dvorišna y 11.0→13.5).
3. Pergola nema dubinu krova iz referenci: podići louver ravan na z=26.55 (0.25 m iznad parapeta), zadržati x 5.7–28.5, stubovi 0.15×0.15 na ivicama terasa, overhang 0.6–0.8 m tako da repove rebara vidi u silueti.
4. Prozori zapadnog krila su ravni kvadrati: useći reveal 0.12 m duboko oko svakog otvora 1.2×1.6 (2 kol × 6 redova, pragovi FFL+0.9), da mreža „probije" tamnu masu.
5. Slijepo jezgro (bay 7): kontinuirani krem panel 4.0→22.35 sa po jedan prorez 0.45 m širine po spratu (FFL+0.9 → FFL+2.6), ne stak tamnih kutija.

**Judge 2 (Materijali, Detalji & Atmosfera): 5.5/10**

Šta radi: antracit kontrast (PR baza, tamni „comb" povučenih spratova); topli tačkasti downlightovi u logđama; ritam travnatih ostrva/stubića u dvorištu; hrastova akcentna traka na spoju krila.

Ispravke (materijali/detalji):
1. MAT_Travertine: fugne se ne čitaju — paneli efectивно inset 10–12 mm oko 12 mm fuge (backing 25 mm iza lica panela) da EEVEE uhvati shadow linije; zagrijati base ka #E0D0B2.
2. MAT_Glass_Balustrade čita se kao mat bijeli zid: alpha ~0.2, roughness ~0.05, EEVEE blend; rukohvat ~0.04×0.02, stubići ~0.03; isto za paviljon.
3. MAT_Wood_Slats ekrani su ravni štampani stripeovi: pravi relief — letvice 0.05×0.07 iznad tamnog usađenog backing panela (50 mm shadow gap), okvir slobodnih ekrana MAT_Pergola_Metal šinama gore+dolje.
4. MAT_Anthracite_Plaster krilo je bezoblična crna ploča: osvijetljiti na ~#3A3D40, usačiti prozore 80–100 mm, dodati full-height MAT_Wood_Slats traku na uličnoj ivici krila.
5. Dvorište previše ravno: zagrijati MAT_Concrete_Paving ka #C9C2B4 + mreža fuge 0.6×0.9 m sa 10 mm usađenim fugama; klupe od 1.8 m (MAT_Wood_Slats sjedalo na tamnoj bazi) u skali galerija-aura-eksterijer.jpg.

**Odluka:** 7/10 i 5.5/10 < 8.0 → Modeller primenjuje SVE ispravke, snima `aura_vozdovac_v2.blend`, renderuje `round-02`, ponavlja suđenje.
## Round 02 — primenjene ispravke runde 1 → `aura_vozdovac_v2.blend`, renderi `round-02`

Modeller ispravke (oba sudije):
- Logđe produbljene na 1.50 m (backing y 1.5/12.0), return-ovi 0.15 m sa sve 4 strane, ograda 1.10 m preko cele širine otvora.
- Travaertin: base zagrejana na #E0D0B2; fuge 25 mm, paneli 10 mm proud (shadow-gap geometry).
- Staklo (prozori + ograde): alpha-blend (EEVEE BLEND), transmission off, alpha 0.5 / 0.15, rukohvati 0.03×0.025, stubići 0.03; podium ograde ponovljene tanke sa stubićima.
- Letvice: backing tamni panel iza ekrana (logđe + spratovi 6/7) + metalne šine gore/dolje; akcentne trake izvučene 80 mm ispred fasade; nova traka na zapadnoj uličnoj ivici krila.
- Antracit malter osvetljen na #43464A; prozori krila usačeni 100 mm u zid (reveal senči mrežu).
- Terase: fascia usačena 0.20 m (shadow reveal) + antracit upstand 0.30 m na ivicama; ograde terasa od z+0.30.
- Pergola 7: louver krov podignut na z=26.35–26.55 (iznad parapeta), overhang 0.7 m, stubovi 0.15 na ivicama terasa.
- Jezgro (bay 7): paneli sa po jedrim prorezom 0.45 m po spratu (FFL+0.8→+2.6) + tamni backing proreza.
- Dvorište: podna mreža fuge 0.6×0.9 m (podsjećeni paneli iznad tamne podloge), klupe 1.8 m letvice na tamnoj bazi, paving zagrejan na #C9C2B4.
- MAT_Interior_Glow snižen na 1.1 (danji render bez pregorelih logđa).

**Odluka:** round-02 renderi prosleđuju na suđenje (run 2).

## Round 02 — rezultati suđenja

**Judge 1 (geometrija): 7.5/10** | **Judge 2 (materijali): 7.0/10** → obe < 8.0, runda 3.

Judge 1 ispravke: (1) prozorska mreža krila: zadržati 6 redova na sill FFL+0.9, bez PR reda; (2) dvorišna lica krila (y=13.5) dodati 2×6 prozora 1.2×1.6; (3) usačiti sve prozore krila 0.18 m sa return-ovima; (4) ukloniti kontinuirane tanke trake na uglovima x=0/34.2 → diskretni drveni ekrani 0.4 m na ivicama bays 1, 4, 7, 10; (5) PR mullioni svakih ~2.85 m.
Judge 2 ispravke: (1) travertin toplije #D8C4A0 + roughness 0.75; (2) staklo ograda alpha 0.2, roughness 0.05; (3) terasa 6/7: downlight tačke ispod krova + tamni shadow-reveal 20 mm na vrhu fascija; (4) popločanje toplije #B7AFA2 + dublji kontrast fuga; (5) alubond roughness ~0.42 + horizontalne linija fuge.

## Round 03 — primenjene ispravke runde 2 → `aura_vozdovac_v3.blend`, renderi `round-03`

- Krila: prozorska mreža 2×6 na svim trima licima (street y=−6, north y=13.5, west x=−9), sill FFL+0.9, usačeni 0.18 m sa reveal-om; severno lice razsečeno na segmente oko otvora.
- Ugolni tanke trake x=0/34.2 uklonjene; diskretni hrastovi ekrani 0.4 m na ivicama bays 2.85/11.4/19.95/28.5, obe fasade, 120 mm proud.
- PR mullioni 0.12 m ispred stakla svakih 2.85 m (13 kom po fasadi).
- Travaertin #D8C4A0 / roughness 0.75; popločanje #B7AFA2 + fuge 20 mm; alubond roughness 0.42 + horizontalne linije fuge svakih 1.2 m; trava desaturirana #66754F; staklo ograda alpha 0.2.
- Terase: downlight tačke isponad rebara + tamni 0.20 m reveal na vrhu fascija (S/C/E, nivo 6 i 7).

**Odluka:** round-03 renderi prosleđuju na suđenje (run 3).

## Round 03 — rezultati suđenja

**Judge 1 (geometrija): 8/10 ✓** | **Judge 2 (materijali): 7.5/10 ✗** → runda 4.

Judge 1 ispravke: (1) PR storefront usačiti na y=1.1 + soffit 0.8 m (z 3.2–4.0) + ulazni portal 2.85×3.2 u bay 6; (2) loggia back wall: hrastova letvic backing naizmeničnih bays (y 1.42/11.92) da udubljenja čitaju tamno; (3) pergola: edge beam 0.12 m, razmak rebara 0.6, protezanje canopy 2.85→31.35; (4) fascije spratova 0.10 m proud + shadow reveal 0.04 gore/dolje; (5) bay-edge ekrani segmentisati po spratu (gap 0.12 na svakom FFL).
Judge 2 ispravke: (1) downlight diskovi flush u soffit (terasa 6/7), bez lebdećih, emisija ~1/4; (2) travertin: fuge 1.2 m mreže sa tamnijom podlogom iza panela; (3) staklo ograda alpha ~0.13, tint blago zeleno-belo; (4) alubond: joint linije #17191B deblje, mullioni u prozorima krila; (5) prozorsko staklo roughness 0.05 + desaturirano; popločanje #BCB2A0.

## Round 04 — primenjene ispravke runde 3 → `aura_vozdovac_v4.blend`, renderi `round-04`

- PR: staklo + mullioni usačeni na y=1.1 (poravnato sa loggia linijom), soffit 3.2–4.0, glow pomeren na y=1.5/12.0; ulazni portal bay 6 (x 14.25–17.1) usačen 1.6 m sa jamnama + header + staklom.
- Logđe: naizmenični bayevi dobijaju tamni panel + hrastove letvice na zadnjem zidu (y 1.41/12.09) — udubljenja naizmenično tamna/svetla kao na referencama.
- Pergola 7: edge beams 0.12 m (z 26.23–26.35), razmak rebara 0.6 m, protezanje x 2.85–31.35 + stubovi na krajevima.
- Fascije tipskih spratova 0.10 m proud + tamne linije reveal-a 0.04 m gore/dolje (S/C/E, ploče 0–4 i 6; terase 5–6 ostaju usačene sa TerrRev).
- Bay-edge ekrani segmentisani po spratu (6 segmenata, shadow gap 0.12 na FFL).
- Downlighti terasa 6/7 flush u soffit (21.98–22.08 / 25.99–26.09), emisija 5→2.
- Staklo ograda: #E6EFE9 alpha 0.14; prozorsko staklo #A8B4B6 roughness 0.05; popločanje #BCB2A0; alubond joint linije #17191B 30 mm; mullioni u svim prozorima krila.

**Odluka:** round-04 renderi prosleđuju na suđenje (run 4).

## Round 04 — rezultati suđenja

**Judge 1 (geometrija): 7.5/10 ✗** | **Judge 2 (materijali): 7.5/10 ✗** → runda 5 (poslednja u cap-u od 6).

Judge 1: (1) canopy crown debeo 0.30–0.35 m fascia + rafter sloj ispod rebara (0.20×0.25 @0.6, 0.9 m proud) + spuštanje canopy tako da donja strana bude ~2.7 m iznad 22.35; (2) PR shadow rebate 0.10×0.12 oko svakog otvora + staklo nazad na y≈1.4 + portal 0.30 m proud; (3) drveni backing na CELOG bayu (ne po spratu): izabrane kolone bays; (4) wing reveal rebate 0.08 + vertikalne joint linije @2.7 m; (5) loggia head/jamb rebate 0.05×0.08.
Judge 2: (1) staklo tamniji sivo-zeleni tint; glow amber jačevar + per-bay on/off; (2) travertin honey-tan + toplije sunce, manje sky; (3) downlight topla boja, flush; (4) ograda tamnija + manje speculara; (5) podium: tamni inlay border, klupe sa vidljivim letvicama, veći topli bollard cap.

## Round 05 — primenjene ispravke runde 4 → `aura_vozdovac_v5.blend`, renderi `round-05`

- Staklo prozora tamniji sivo-zeleni tint (#5C6663, roughness 0.08); MAT_Interior_Glow amber #FFC078 jačina 0.8 + per-bay on/off (street lit bays {1,5,9}, courtyard {0,4,8}, ostali tamni).
- Travertin honey-tan #D5B285; sun topliji (1.0,0.78,0.55) jačina 4.5; world 0.55 (manje ravnog neba).
- Downlight topli #FFC078 jačina 1.5; staklo ograda #C4D2CC alpha 0.10, specular 0.1.
- Canopy kruna: fascia 0.32 m duboka po obodu, rafter sloj 0.20×0.25 @0.6 sa 0.9 m overhang sa ulične strane, donja strana 25.05 (~2.7 m iznad terasa 7), stubovi 0.15.
- PR: shadow rebate 0.10×0.12 oko svakog otvora (head na soffit liniji, jambe na ivicama bays), staklo+mullioni nazad na y≈1.4, portal 0.30 m proud + shadow gap.
- Loggia backing na celim bayevima (street {2,8}, courtyard {1,9}) — vertikalne drvene trake; head/jamb rebate 0.05×0.08 na svakom otvoru logđe.
- Krila: reveal rebate 0.08 m oko svakog otvora + vertikalne joint linije @2.7 m na sva tri lica.
- Podijum: tamni inlay border, klupe sa širim hrastovim letvicama (0.10 m), bollard cap 0.14 m.
- QA kamera penthouse preusmerena ispod snižene krune (z 23.8).

**Odluka:** round-05 renderi prosleđuju na suđenje (run 5).

## Round 05 — rezultati suđenja: STOP uslov ispunjen

**Judge 1 (geometrija): 8/10 ✓** | **Judge 2 (materijali): 8/10 ✓** → obe ≥ 8.0, petlja staje (run 5 od 6).

Šta radi (obe sudije): per-bay amber on/off staklo sa drvenim trakama nosi fasadu; tamna krila sa joint linijama; PR baza + inlay; krovna krina kao tamna traka; loggia reveals i čisto staklo ograda; penthouse closeup hvata karakter materijala.

Rezidualni nitpicks (ispod praga, zabeleženo za buduće runde/Three.js verziju): repski repovi iznad fascije krune; PR dubina ne čita na 720p; horizontalne fuge spandrela suptilne; krila prozori kao ravne amber kartice (vec delom rešeno mullionima); podium void na 720p; terrace floor/soffit pretamni u closeup; lawn decali; sky ravno polje.

**Final:** `assets/blender/aura_vozdovac_final.blend` (copy of v5).

## Hitboxevi + web GLB izvoz (2026-12-10, van QA loopa)

- `Aura_Units` kolekcija: 75 klikabilnih hitboxeva — `UNIT_F01_01…UNIT_F07_71` (globalni red 1–71 po `A-101…A-707`) i `COMM_PR_01…04`; zatvoreni low-poly bokovi, 5 cm izbačeni ispred fasadne linije (y −0.05 / 13.55) da raycaster uvek pogađa hitbox pre stakla; `COMM_PR_04` = L-prizma (bbox se seče iza `COMM_PR_02`, bez preklapanja); svi dele `MAT_Unit_Hitbox` (alpha 0.18).
- `FLOOR_00…FLOOR_07` prazni čvorovi (ishodište, identitet) su roditelji hitboxeva; 3.250 fasadnih objekata zalepljeno po spratu po Z-preklapu trake (>50% visine; krila 0–22.35, kontinuirani skinovi i PR postament ostaju u korenu). Izolacija sprata u Three.js = visibility `FLOOR_XX` čvora.
- Kontrolni renderi (orto, boje po spratu): `docs/3d/renders/hitboxes-check/street.png` + `courtyard.png` — svih 8 spratnih traka, bez rupa, preklapanja i promašenih spratova; jedini prorezi su jezgro (bay 7) i nekomercijalni PR bayevi.
- Izvoz: `public/sites/auravozdovac/models/aura-vozdovac.glb` (2.7 MB, Draco, Y-up, 3.582 čvora, bez kamera/svetla, 13 materijala, `unitId` extras) + nekompresovan backup `assets/blender/aura-vozdovac-raw.glb` (6.3 MB); scena sačuvana kao `assets/blender/aura_vozdovac_with_units.blend`.
- Katalog: `src/data/aura-units.json` + `src/types/aura-units.ts` — 71 stan + 4 lokala; `meshName` 1:1 verifikovan u oba GLB-a (svi čvorovi pod tačnim `FLOOR_XX` roditeljem).

## Round 06 (Claude) — 2026-12-10 → `aura_vozdovac_with_units.blend`, renderi `round-06-claude`

Poređeno sa `ulica.jpg`, `stanovi-desktop-full.png`, `fasada-eksterijer-zamena.jpg`, `perspektiva.jpg`, `terasa2.jpg`, `dvoriste.jpg`, `gallery-aura-eksterijer.jpg`. Ocenu je dao autor izmena, bez nezavisnih sudija kao u rundama 1–5. Stanje pre runde: `assets/blender/aura_vozdovac_qwen_backup.blend`.

**Uzroci nađeni u round-05 modelu**
- `SM_PR_Walls` je bio pun blok ispred izloga (staklo zazidano); `SM_Back_L*` i `SM_Setback_L*` puni blokovi iza prozora (bez dubine).
- `MAT_Glass_*` je imao IOR 1.0, dakle bez refleksije.
- Jezgro modelovano na x 19.95–22.80, preko stanova A-107…A-507; spec i hitboxovi ga drže na x 17.10–19.95.
- Krilo bez panela u prizemlju (S i W), stubići na ulici lebde 1.05 m, pregrade terasa paralelne sa fasadom.

**Urađeno**
- Prozori: niša, kutija za roletne, krila, donje fiksno polje, zavese, sobe dubine 1.0–1.4 m sa atlasom renderovanih enterijera. Osvetljeno 67 od 243 (27.6 %).
- Prizemlje: izlozi na sva 4 lokala (L-01…L-04), ulični i dvorišni portal sa lobijem, prolaz ka garaži kroz krilo, rampa, tabla sa znakovima, kamene žardinjere i stepenice.
- Fasada: travertin u pločama po traveju i spratu, fuga 14 mm, bevel 7 mm; jezgro kao uvučen antracit trakt; hrast u prozorskim poljima i lođama; downlight u svakoj lođi.
- 6. i 7. sprat: konzole bez stubova, staklene nadstrešnice, ograde sa tankim profilom, pregrade upravno na fasadu.
- Dvorište: svih 6 icosphere stabala obrisano. **Stabla su urađena u Blenderu** (3 ružičasta + 3 zelena, grane + slojevite krošnje od alpha-mask listova, dele mesh), pa nije potrebno raditi ih u Three.js. Živica, trave, klupe sa naslonom, svetlosni stubovi, stakleni paviljon, hrastova pergola nad rampom.

**Korekcije posle probnih rendera**
1. Travertin i hrast smireni, ograde manje zelene, zabat sklonjen iz ugaonih lođa, downlighti 7. sprata zamenjeni zidnim lampama.
2. Listovi okrenuti ka posmatraču, duple lampe uz portal, proporcija table, višak kamena na terasi kod jezgra, letvice 6. sprata koje su virile van ugla.
3. Posle provere na webu: neprovidni materijali jednostrani (uklanja pruge od senke), listovi sa istim normalama na obe strane.

**Odstupanja od `aura-building-spec.json`** (po klijentovim slikama): prozori imaju parapet 0.65 m umesto stakla od poda; ploče travertina su krupne umesto 1.40×0.70; čelične pergole nemaju stubove; ploča 7. sprata uvučena 0.35 m od linije fasade.

**Provera**
- 75 hitboxova i `FLOOR_00..07` identični backup-u (roditelj, matrica, verteksi, `unitId`) u ponovo otvorenom `.blend` fajlu.
- `node scripts/verify-aura-glb.mjs`: 75/75 `meshName`, pomeraj 0.000 mm, PASS.
- Osa „Pogleda sa terase“ u geometriji: 0 od 71 zaklonjenih (ranije 37).
- GLB: 2.23 MB (ranije 2.82), 226 mesh čvorova (ranije 3.574), 138.518 trouglova, 11 WebP tekstura ≤ 1024 px, Draco.
- `/stanovi` u Chrome-u: hover na svih 75 jedinica, klik, fokus sprata, ogledni stan, mobilni prikaz, bez grešaka u konzoli.

**Napomene**
- Renderi su Cycles, AgX, 1920×1080. Ulična i dvorišna strana imaju posebno sunce; okolne zgrade su iz OSM bake-a i postoje samo u renderu.
- Gabarit nije menjan: prava zgrada ima razlomljene volumene i isturene balkone na uglu.
- Web: teren je na y ≈ 0, pa se trotoar, stepenice i donji deo rampe vide samo u Blenderu.
- Web, popravljeno posle runde: u „Pogledu sa terase“ kamera stoji unutar bakarnog proxy-ja izabranog stana, pa je pogled bio obojen. Proxy-ji su sada sakriveni i ne hvataju miša dok je režim uključen (`AuraBuildingScene.tsx`). Stanovi u prozorskim travejima (6 po spratu, 1–5) gledaju kroz prozor, pa se vide okviri.
- Web, postojalo i ranije: podrazumevano svetlo (zima 08:30) je vrlo tamno. U kadru „Dvorište“ susedna OSM zgrada zaklanja donje spratove.

**Ponavljanje**
```
blender -b --factory-startup --python scripts/blender/aura_textures.py -- assets/blender/textures
blender -b assets/blender/aura_vozdovac_qwen_backup.blend --python scripts/blender/aura_build_round06.py -- assets/blender/aura_vozdovac_with_units.blend
blender -b assets/blender/aura_vozdovac_with_units.blend --python scripts/blender/aura_render_qa.py -- docs/3d/renders/round-06-claude
blender -b assets/blender/aura_vozdovac_with_units.blend --python scripts/blender/aura_export_web.py -- public/sites/auravozdovac/models/aura-vozdovac.glb
node scripts/verify-aura-glb.mjs
```

## Ogledni stan A-504 (Claude) — 2026-12-10 → `aura_showflat.blend`, renderi `showflat-claude`

Poređeno sa `stan-dnevna-soba-aura.png` i `interior-1/2/3/4/9/11.jpg`. Ocenu je dao autor izmena. Stanje pre runde: `assets/blender/aura_showflat_qwen_backup.blend`. Rađeno headless Blenderom (CLI).

**Uzroci nađeni u starom modelu**
- „Polica“ preko prolaza je bila slavina `Kit_Faucet` razvučena na x −0.60…4.55. Probijala je istočni zid i širila bounding box, pa je viewer ceo stan postavljao 0.5 m u stranu od ose A-504.
- Obloga kupatila je zazidavala vrata i prozor; tuš staklo je sečlo vrata; stočić na terasi je stajao na teleport tački.

**Urađeno**
- Ceo nameštaj, obloge i rasveta iznova; ljuska i raspored prostorija isti. Jastuci, jorgan i prekrivači su cloth simulacija. Klizna vrata ka terasi su otvorena.
- Viewer nema environment mapu i ima slabo hemisferno svetlo, pa je svetlo lampi (bez sunca) ispečeno u 5 emissive atlasa na TEXCOORD_1. Osnovne boje i dalje reaguju na sunce iz viewera. Ogledalo je unapred renderovana slika odraza.
- Stakla su jednostrani poligoni okrenuti napolje: ne zaklanjaju sunce u shadow mapi i ne vide se iznutra.

**Ugovor sa `ShowFlatMode.tsx`** (`node scripts/verify-showflat-glb.mjs`: PASS): 5 `WALK_*` mreža, iste zone, pod na y = 0, bounding box x ±3.54, z −8.24…1.33.

**Kod:** `AuraBuildingScene.tsx` — hitboxovi zgrade ne hvataju miša dok je ogledni stan aktivan (ranije je klik na pod otvarao panel stana). Omotač trake sa sobama više ne guta klikove na pod pored nje. `ShowFlatMode.tsx` — pri prelasku u sobu kamera se okreće ka `ROOM_LOOK_AT` tački te sobe; klik-za-hodanje zadržava pravac pogleda.

**GLB:** 2.75 MB, 156.922 trougla, 104 draw calla, Draco + WebP.

**Poznato**
- Teleport „Spavaća soba“ je bio iznad kreveta (1.7, −6.5); pomeren je odmah iza vrata (1.7, −5.3) u `ShowFlatMode.tsx`.
- Spavaća soba u planu nema prozor; ljuska nije menjana.

**Ponavljanje**
```
blender -b --factory-startup --python scripts/blender/showflat_textures.py -- assets/blender/textures/showflat
blender -b assets/blender/aura_showflat_qwen_backup.blend --python scripts/blender/showflat_build.py -- assets/blender/aura_showflat.blend
blender -b assets/blender/aura_showflat.blend --python scripts/blender/showflat_render.py -- docs/3d/renders/showflat-claude
blender -b assets/blender/aura_showflat.blend --python scripts/blender/showflat_export.py -- public/sites/auravozdovac/models/aura-showflat.glb
node scripts/verify-showflat-glb.mjs
```
