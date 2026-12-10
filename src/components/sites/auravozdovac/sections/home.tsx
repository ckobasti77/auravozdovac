import { dictionary } from "@/lib/aura/dictionary";
import { ICONS, IMG, VIDEO, type Locale } from "@/lib/aura/nav";
import { Counter } from "../Counter";
import { GalleryCarousel } from "../GalleryCarousel";
import { Reveal } from "../Reveal";

const whyImages = [
  { src: `${IMG}/gallery-aura-eksterijer.jpg`, alt: "Aura eksterijer" },
  { src: `${IMG}/gallery-aura2.jpg`, alt: "Aura dvorište" },
  { src: `${IMG}/gallery-aura3.jpg`, alt: "Aura okruženje" },
  { src: `${IMG}/gallery-aura4.jpg`, alt: "Aura detalji" },
];

const whyStats = [
  { icon: "building.svg", value: 3, suffix: "", labelKey: "stat1Label" as const },
  { icon: "units.svg", value: 200, suffix: "+", labelKey: "stat2Label" as const },
  { icon: "parking.svg", value: 300, suffix: "+", labelKey: "stat3Label" as const },
];

export function HomeSections({ locale }: { locale: Locale }) {
  const d = dictionary[locale];
  const heroCta = locale === "en" ? "/en/location" : "/lokacija";
  const contactCta = locale === "en" ? "/en/contact" : "/kontakt";

  return (
    <>
      {/* HERO / O PROJEKTU */}
      <section className="relative min-h-screen w-full flex items-center pt-18 overflow-hidden bg-[url('/sites/auravozdovac/images/oblik-gore.png')] bg-repeat bg-top bg-cover">
        <div className="absolute bottom-0 left-0 w-full leading-none">
          <svg viewBox="0 0 1440 120" className="w-full h-40" preserveAspectRatio="none">
            <path
              d="M0,64 C240,120 480,0 720,32 C960,64 1200,120 1440,80 L1440,120 L0,120 Z"
              fill="#ffffff"
            />
          </svg>
        </div>
        <div className="w-full max-w-7xl mx-auto px-8 py-20 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          <Reveal
            hidden="opacity-0 -translate-x-10"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <div className="relative w-full max-w-120 mx-auto">
              <div className="absolute -bottom-4 -left-4 right-4 top-4 bg-[#C8956C]/20 rounded-[220px_220px_8px_8px]" />
              <div className="relative overflow-hidden rounded-[220px_220px_8px_8px] aspect-4/5 shadow-lg">
                <video
                  src={`${VIDEO}/vozdovac-aura.mp4`}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </div>
              <div className="absolute bottom-10 right-0 bg-[#1A0A00] px-6 py-3">
                <p className="text-[10px] font-semibold text-[#C8956C] tracking-[3px] uppercase">
                  {d.hero.location}
                </p>
              </div>
            </div>
          </Reveal>
          <Reveal
            hidden="opacity-0 translate-x-10"
            visible="opacity-100 translate-x-0"
            duration="duration-700"
          >
            <p className="text-[10px] font-semibold text-[#C8956C] tracking-[4px] uppercase mb-5">
              {d.hero.label}
            </p>
            <h1 className="text-[clamp(36px,4vw,56px)] font-semibold text-[#1A0A00] leading-tight mb-8">
              {d.hero.title}
            </h1>
            <p className="text-[15px] text-[#5a4535] leading-[1.85] mb-5">{d.hero.description}</p>
            <p className="text-[15px] text-[#5a4535] leading-[1.85] mb-10">
              {d.hero.description2}
            </p>
            <a
              href={heroCta}
              className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#C8956C] tracking-[3px] uppercase border border-[#C8956C] px-7 py-3.5 hover:bg-[#C8956C] hover:text-[#1A0A00]"
            >
              {d.hero.cta}
            </a>
          </Reveal>
        </div>
      </section>

      {/* ZAŠTO AURA? */}
      <section className="bg-white pt-4 pb-24 md:py-24 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6">
          <Reveal
            className="text-center mb-16"
            hidden="opacity-0 translate-y-6"
            visible="opacity-100 translate-y-0"
            duration="duration-700"
          >
            <h2 className="text-4xl md:text-5xl font-semibold tracking-wide text-[#072d2c]">
              {d.why.title}
            </h2>
            <p className="mt-6 md:max-w-3xl mx-auto text-[#072d2c] leading-relaxed text-sm md:text-base">
              {d.why.description}
            </p>
          </Reveal>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6 mb-20">
            {whyImages.map((img, i) => (
              <Reveal
                key={img.src}
                className="relative aspect-square overflow-hidden group"
                hidden="opacity-0 translate-y-8"
                visible="opacity-100 translate-y-0"
                duration="duration-700"
                delay={i * 120}
              >
                <img
                  alt={img.alt}
                  loading="lazy"
                  decoding="async"
                  className="object-cover absolute inset-0 w-full h-full transition-transform duration-700 group-hover:scale-105"
                  src={img.src}
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/40 to-transparent opacity-70 group-hover:opacity-90 transition" />
              </Reveal>
            ))}
          </div>
          <div className="grid grid-cols-3 border-t border-neutral-200">
            {whyStats.map((stat, i) => (
              <Reveal
                key={stat.icon}
                className={`text-center py-12 border-b border-neutral-200 ${
                  i === 0 ? "border-l border-r" : "border-r"
                }`}
                hidden="opacity-0 translate-y-6"
                visible="opacity-100 translate-y-0"
                duration="duration-700"
                delay={300 + i * 150}
              >
                <div className="flex justify-center mb-4 md:min-h-28">
                  <div className="relative w-12 h-12 md:w-18.75 md:h-18.75">
                    <img
                      alt={d.why[stat.labelKey]}
                      loading="lazy"
                      decoding="async"
                      className="object-contain absolute inset-0 w-full h-full"
                      src={`${ICONS}/${stat.icon}`}
                    />
                  </div>
                </div>
                <p className="text-2xl md:text-5xl font-semibold text-[#072d2c] tabular-nums">
                  <Counter value={stat.value} suffix={stat.suffix} locale={locale} delay={300 + i * 150} />
                </p>
                <p className="mt-3 text-[10px] md:text-xs tracking-[0.3em] uppercase text-[#072d2c]">
                  {d.why[stat.labelKey]}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ZAKAŽITE SASTANAK */}
      <section className="relative flex items-center justify-center min-h-105 overflow-hidden">
        <div className="absolute inset-0">
          <img
            alt="Aura building background"
            loading="lazy"
            decoding="async"
            className="object-cover object-center absolute inset-0 w-full h-full"
            src={`${IMG}/zakazi-sastanak-aura.jpg`}
          />
          <div className="absolute inset-0 bg-linear-to-b from-[#072d2c]/60 to-[#072d2c]/20" />
        </div>
        <div className="relative z-10 text-center px-6 md:px-12 py-16 max-w-3xl">
          <Reveal
            hidden="opacity-0"
            visible="opacity-100"
            duration="duration-700"
            delay={200}
          >
            <p className="text-[10px] md:text-xl font-semibold text-[#C8956C] tracking-[5px] uppercase mb-5">
              {d.cta.label}
            </p>
          </Reveal>
          <Reveal
            className="w-full"
            hidden="opacity-0 translate-y-8"
            visible="opacity-100 translate-y-0"
            duration="duration-900"
          >
            <h2 className="text-2xl md:text-5xl font-semibold text-white uppercase mb-10 tracking-[2px]">
              {d.cta.title}
            </h2>
            <Reveal
              className="h-px bg-[#C8956C] mx-auto mb-10"
              hidden="w-0"
              visible="w-full"
              duration="duration-800"
              delay={400}
            />
            <a
              href={contactCta}
              className="inline-flex items-center gap-3 uppercase text-[11px] font-bold tracking-[3.5px] px-10 py-4 transition-all duration-200 shadow-md bg-[#C8956C] shadow-[0_4px_16px_rgba(200,149,108,0.2)] text-[#1A0A00]"
            >
              {d.cta.title}
              <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
                <path
                  d="M1 6H17M17 6L12 1M17 6L12 11"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </Reveal>
        </div>
        <Reveal
          className="absolute top-8 left-8 w-10 h-10 border-t border-l border-[#C8956C]/40"
          hidden="opacity-0"
          visible="opacity-100"
          duration="duration-800"
          delay={800}
        />
        <Reveal
          className="absolute bottom-8 right-8 w-10 h-10 border-b border-r border-[#C8956C]/40"
          hidden="opacity-0"
          visible="opacity-100"
          duration="duration-800"
          delay={800}
        />
      </section>

      {/* DOŽIVI AURU KROZ SLIKE (wrapped in the oblik-dole2 texture div, as in source) */}
      <div className="bg-[url('/sites/auravozdovac/images/oblik-dole2.png')] bg-repeat bg-top bg-cover">
        <section className="py-24 px-0 overflow-hidden sm:py-20">
          <div className="max-w-7xl mx-auto px-8 md:mt-4">
            <Reveal
              className="text-center mb-5 md:mb-20"
              hidden="opacity-0 translate-y-6"
              visible="opacity-100 translate-y-0"
              duration="duration-700"
            >
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold text-[#072d2c] mb-4 tracking-wide">
                {d.gallery.title}
              </h2>
              <p className="text-sm md:text-base text-[#072d2c] leading-relaxed max-w-2xl mx-auto mb-12">
                {d.gallery.description}
              </p>
            </Reveal>
            <GalleryCarousel locale={locale} />
          </div>
        </section>
      </div>
    </>
  );
}