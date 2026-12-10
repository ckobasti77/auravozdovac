import { dictionary } from "@/lib/aura/dictionary";
import { ICONS, IMG, VIDEO, type Locale } from "@/lib/aura/nav";
import { Reveal } from "../Reveal";

const prvaFazaGallery = [
  { key: "dnevna1", src: `${IMG}/stan-dnevna-soba-aura.png` },
  { key: "trpezarija1", src: `${IMG}/interior-9.jpg` },
  { key: "kupatilo", src: `${IMG}/interior-11.jpg` },
  { key: "spavaca1", src: `${IMG}/interior-4.jpg` },
  { key: "dnevni", src: `${IMG}/interior-3.jpg` },
  { key: "trpezarija2", src: `${IMG}/interior-2.jpg` },
  { key: "spavaca2", src: `${IMG}/interior-1.jpg` },
] as const;

const copperFilter =
  "brightness(0) saturate(100%) invert(68%) sepia(21%) saturate(711%) hue-rotate(338deg) brightness(90%) contrast(87%)";

export function FazeSections({ locale }: { locale: Locale }) {
  const d = dictionary[locale];
  // Dictionary keeps the source's /video/... paths; rewrite to the local prefix.
  const desktopVideo = `${VIDEO}${d.fazeVideo.desktopSrc.replace("/video/", "/")}`;
  const mobileVideo = `${VIDEO}${d.fazeVideo.mobileSrc.replace("/video/", "/")}`;

  return (
    <>
      {/* VIDEO HERO */}
      <section className="relative w-full overflow-hidden bg-white" id="video">
        <div className="relative min-h-screen md:h-[55vw] overflow-hidden">
          <video
            src={desktopVideo}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 hidden md:block w-full h-full object-cover object-center"
          />
          <video
            src={mobileVideo}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 block md:hidden w-full h-full object-cover"
          />
        </div>
        <div className="absolute bottom-0 left-0 w-full h-2 bg-white pointer-events-none z-[5]" />
        <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-none z-10">
          <svg viewBox="0 0 1440 320" preserveAspectRatio="none" className="block w-full h-16 sm:h-20 md:h-28">
            <path
              d="M0,140 C140,40 320,0 480,30 C700,70 780,260 1000,260 C1180,260 1300,90 1440,120 L1440,320 L0,320 Z"
              fill="#ffffff"
            />
          </svg>
        </div>
      </section>

      {/* PHASE CARDS */}
      <section className="bg-white px-6 sm:px-12 py-20">
        <div className="flex sm:grid sm:grid-cols-3 gap-4 lg:gap-8 overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none -mx-6 px-6 sm:mx-auto sm:px-0 max-w-6xl [&amp;::-webkit-scrollbar]:hidden">
          <Reveal
            className="relative shrink-0 w-[80%] sm:w-auto aspect-square overflow-hidden shadow-md snap-center cursor-pointer"
            duration="duration-700"
          >
            <div className="absolute inset-0 transition-transform duration-700 scale-100">
              <img
                alt={d.faze.faza1.label}
                className="object-cover absolute inset-0 w-full h-full"
                src={`${IMG}/prva-faza-icon.png`}
              />
            </div>
            <div className="absolute inset-0 transition-opacity bg-gradient-to-t from-[#1b3a3a]/80 via-transparent to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 bg-[#1b3a3a]/90 py-3">
              <p className="text-center text-white text-xs sm:text-sm tracking-[3px] uppercase font-semibold">
                {d.faze.faza1.label}
              </p>
            </div>
          </Reveal>
          {[
            { label: d.faze.faza2.label, img: `${IMG}/perspektiva.jpg` },
            { label: d.faze.faza3.label, img: `${IMG}/gallery-aura2.jpg` },
          ].map((phase) => (
            <Reveal
              key={phase.label}
              className="relative shrink-0 w-[80%] sm:w-auto aspect-square overflow-hidden shadow-md snap-center cursor-pointer"
              duration="duration-700"
            >
              <div className="absolute inset-0 transition-transform duration-700">
                <img
                  alt={phase.label}
                  className="object-cover blur-[2px] scale-105 absolute inset-0 w-full h-full"
                  src={phase.img}
                />
              </div>
              <div className="absolute inset-0 transition-opacity bg-[#1b3a3a]/60" />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <div className="w-6 h-6 border-2 border-white/70 border-dashed rounded-full animate-spin mb-2" />
                <p className="text-xs tracking-[3px] uppercase">{d.faze.soon}</p>
              </div>
              <div className="absolute bottom-0 left-0 right-0 bg-[#1b3a3a]/90 py-3">
                <p className="text-center text-white text-xs sm:text-sm tracking-[3px] uppercase font-semibold">
                  {phase.label}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* PRVA FAZA OBUHVATA */}
      <section className="pt-10 md:py-16 px-6 sm:px-12 text-center">
        <Reveal className="max-w-4xl mx-auto" duration="duration-700">
          <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-medium text-[#1b3a3a] mb-3 tracking-[4px] uppercase">
            {d.faze.sectionTitle}
          </h1>
          <div className="w-12 h-0.5 mx-auto mb-7" />
          <p className="text-sm sm:text-base font-medium text-[#4a5a55] leading-relaxed max-w-3xl mx-auto">
            {d.faze.sectionDescription}
          </p>
        </Reveal>
      </section>

      {/* 71 UNITS + GALLERY */}
      <section className="bg-white px-6 sm:px-12 py-16 md:py-20 overflow-hidden">
        <div className="max-w-[1920px] mx-auto grid grid-cols-1 md:grid-cols-[260px_1fr] lg:grid-cols-[460px_1fr] gap-8 md:gap-1 items-center">
          <Reveal
            className="flex flex-col items-center text-center"
            hidden="opacity-0 -translate-x-8"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="relative w-12 md:w-22 h-12 md:h-22 mb-4">
              <img
                alt=""
                className="object-contain absolute inset-0 w-full h-full"
                src={`${ICONS}/units.svg`}
              />
            </div>
            <p className="text-4xl sm:text-5xl font-bold text-[#1b3a3a] mb-1">71</p>
            <p className="text-sm sm:text-base text-[#4a5a55] uppercase tracking-[1px] whitespace-pre-line">
              {d.prvaFaza.unitsLabel}
            </p>
          </Reveal>
          <Reveal
            hidden="opacity-0 translate-x-10"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="flex gap-4 md:gap-10 overflow-x-auto snap-x snap-mandatory select-none cursor-grab active:cursor-grabbing [&amp;::-webkit-scrollbar]:hidden [scrollbar-width:none] pr-6 sm:pr-12 -mr-6 sm:-mr-12">
              {prvaFazaGallery.map((item) => (
                <div
                  key={item.key}
                  className="relative shrink-0 w-[60%] sm:w-[32%] md:w-[50%] lg:w-[40%] aspect-square overflow-hidden snap-start cursor-zoom-in"
                >
                  <img
                    alt={d.prvaFaza.gallery[item.key]}
                    draggable={false}
                    className="object-cover absolute inset-0 w-full h-full"
                    src={item.src}
                  />
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* KASIJA WAVE + split sections: the source keeps this wrapper div OPEN around
          all four split sections (verified in the live DOM — wrapper height = sum of
          the sections), so the absolute wave pins to its bottom edge and shows just
          above the footer. The closing </div> is after the last section below. */}
      <div className="relative bg-white px-6 sm:px-12 overflow-hidden">
        <div className="absolute bottom-0 left-0 w-full h-[280px] sm:h-[360px] md:h-[420px] pointer-events-none z-0">
          <svg viewBox="0 0 1440 420" preserveAspectRatio="none" className="block w-full h-full">
            <defs>
              <linearGradient id="kajsijaFade" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#C8956C" stopOpacity="0.55" />
                <stop offset="55%" stopColor="#C8956C" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#C8956C" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0,420 L0,180 C220,100 360,220 600,160 C860,95 980,210 1200,150 C1320,118 1380,140 1440,170 L1440,420 Z"
              fill="url(#kajsijaFade)"
            />
          </svg>
        </div>

      {/* POSLOVNI PROSTOR */}
      <section className="relative z-10 w-full overflow-hidden bg-[#0d2e2c] mb-16">
        <div className="flex flex-col md:flex-row min-h-[400px] md:min-h-[480px]">
          <Reveal
            className="relative w-full md:basis-3/5 h-64 md:h-auto"
            hidden="opacity-0 -translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <img
              alt={d.poslovni.office.imageAlt}
              className="object-cover absolute inset-0 w-full h-full"
              src={`${IMG}/office-aura.jpg`}
            />
          </Reveal>
          <Reveal
            className="w-full md:basis-2/5 bg-[#0d2e2c] flex flex-col justify-center px-8 sm:px-12 md:px-8 lg:pl-20 lg:pr-16 py-12 md:py-0"
            hidden="opacity-0 translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="flex items-center gap-4 mb-6">
              <div className="relative w-20 h-20 shrink-0">
                <img
                  alt=""
                  className="object-contain absolute inset-0 w-full h-full"
                  src={`${IMG}/ikonica-poslovni-prostor.png`}
                />
              </div>
              <span className="text-5xl sm:text-6xl font-medium text-white">4</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold text-white uppercase tracking-[2px] mb-4">
              {d.poslovni.office.title}
            </h3>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-md">
              {d.poslovni.office.description}
            </p>
          </Reveal>
        </div>
      </section>

      {/* OSTAVA */}
      <section className="relative z-10 w-full overflow-hidden bg-[#0d2e2c] mb-16">
        <div className="flex flex-col md:flex-row min-h-[400px] md:min-h-[480px]">
          <Reveal
            className="relative w-full md:basis-3/5 h-64 md:h-auto md:order-2"
            hidden="opacity-0 translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <img
              alt={d.poslovni.ostava.imageAlt}
              className="object-cover absolute inset-0 w-full h-full"
              src={`${IMG}/ostave-aura.jpg`}
            />
          </Reveal>
          <Reveal
            className="w-full md:basis-2/5 bg-[#0d2e2c] flex flex-col justify-center px-8 sm:px-12 md:px-8 lg:pr-20 lg:pl-16 py-12 md:py-0 md:order-1"
            hidden="opacity-0 -translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="flex items-center md:justify-end gap-4 mb-6">
              <div className="flex flex-col items-start md:items-end">
                <div className="relative w-20 h-20 shrink-0 mb-6">
                  <img
                    alt=""
                    className="object-contain absolute inset-0 w-full h-full"
                    src={`${IMG}/IKONICA-OSTAVE.png`}
                  />
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-white uppercase tracking-[2px] mb-4 text-left md:text-right">
                  {d.poslovni.ostava.title}
                </h3>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-md text-left md:text-right">
                  {d.poslovni.ostava.description}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* GARAŽA */}
      <section className="relative z-10 w-full overflow-hidden bg-[#0d2e2c] mb-16">
        <div className="flex flex-col md:flex-row min-h-[400px] md:min-h-[480px]">
          <Reveal
            className="relative w-full md:basis-3/5 h-64 md:h-auto"
            hidden="opacity-0 -translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <img
              alt={d.poslovni.garaza.imageAlt}
              className="object-cover absolute inset-0 w-full h-full"
              src={`${IMG}/aura-garaze-parking-mesta.jpg`}
            />
          </Reveal>
          <Reveal
            className="w-full md:basis-2/5 bg-[#0d2e2c] flex flex-col justify-center px-8 sm:px-12 md:px-8 lg:pl-20 lg:pr-16 py-12 md:py-0"
            hidden="opacity-0 translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="flex items-center gap-4 mb-6">
              <div
                className="relative w-20 h-20 shrink-0"
                style={{ filter: copperFilter }}
              >
                <img
                  alt=""
                  className="object-contain absolute inset-0 w-full h-full"
                  src={`${ICONS}/parking.svg`}
                />
              </div>
              <span className="text-5xl sm:text-6xl font-medium text-white">103</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold text-white uppercase tracking-[2px] mb-4">
              {d.poslovni.garaza.title}
            </h3>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-md">
              {d.poslovni.garaza.description}
            </p>
          </Reveal>
        </div>
      </section>

      {/* ELEKTRO-PUNJAČI */}
      <section className="relative z-10 w-full overflow-hidden bg-[#0d2e2c] mb-16">
        <div className="flex flex-col md:flex-row min-h-[400px] md:min-h-[480px]">
          <Reveal
            className="relative w-full md:basis-3/5 h-64 md:h-auto md:order-2"
            hidden="opacity-0 translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <img
              alt={d.poslovni.punjaci.imageAlt}
              className="object-cover absolute inset-0 w-full h-full"
              src={`${IMG}/elektricni-punjaci-garaze.jpg`}
            />
          </Reveal>
          <Reveal
            className="w-full md:basis-2/5 bg-[#0d2e2c] flex flex-col justify-center px-8 sm:px-12 md:px-8 lg:pr-20 lg:pl-16 py-12 md:py-0 md:order-1"
            hidden="opacity-0 -translate-x-12"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="flex items-center md:justify-end gap-4 mb-6">
              <div className="flex flex-col items-start md:items-end">
                <div className="flex items-center gap-4">
                  <span className="text-5xl sm:text-6xl font-medium text-white">18</span>
                  <div className="relative w-20 h-20 shrink-0">
                    <img
                      alt=""
                      className="object-contain absolute inset-0 w-full h-full"
                      src={`${IMG}/charger-icon.png`}
                    />
                  </div>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-white uppercase tracking-[2px] mb-4 text-left md:text-right">
                  {d.poslovni.punjaci.title}
                </h3>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-md text-left md:text-right">
                  {d.poslovni.punjaci.description}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
      </div>
    </>
  );
}