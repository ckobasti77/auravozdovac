import { dictionary } from "@/lib/aura/dictionary";
import { IMG, type Locale } from "@/lib/aura/nav";
import { Counter } from "../Counter";
import { Reveal } from "../Reveal";

export function OnamaSections({ locale }: { locale: Locale }) {
  const d = dictionary[locale].onama;
  const contactCta = locale === "en" ? "/en/contact" : "/kontakt";

  const stats = [
    { value: 5, suffix: "", delay: 0, label1: d.stats.years.label1, label2: d.stats.years.label2 },
    { value: 165, suffix: "", delay: 180, label1: d.stats.units.label1, label2: d.stats.units.label2 },
    { value: 15000, suffix: "+", delay: 360, label1: d.stats.sqm.label1, label2: d.stats.sqm.label2 },
  ];

  return (
    <div className="md:bg-[url('/sites/auravozdovac/images/investitor-aura.jpg')] overflow-x-hidden bg-no-repeat bg-top bg-cover">
      <section className="min-h-[90vh] lg:min-h-445 pt-24 pb-0 text-center relative z-10">
        <div className="max-w-4xl mx-auto px-8 py-16 sm:py-12">
          <Reveal
            className="mb-8"
            hidden="opacity-0 -translate-y-4"
            visible="opacity-100 translate-y-0"
            duration="duration-800"
          >
            <h1 className="font-semibold text-4xl sm:text-5xl md:text-6xl lg:text-7xl text-[#1b3a3a] tracking-[4px] uppercase">
              {d.title}
            </h1>
          </Reveal>
          <Reveal
            className="w-15 h-0.5 bg-[#C8956C] mx-auto mb-9"
            hidden="w-0"
            visible="w-15"
            duration="duration-800"
            delay={300}
          />
          <Reveal
            className="text-sm md:text-base text-[#072d2c] leading-relaxed mb-5 max-w-2xl mx-auto"
            hidden="opacity-0 translate-y-3"
            visible="opacity-100 translate-y-0"
            duration="duration-800"
            delay={150}
          >
            <p>{d.paragraph1}</p>
          </Reveal>
          <Reveal
            className="text-sm md:text-base text-[#072d2c] leading-relaxed mb-12 max-w-2xl mx-auto"
            hidden="opacity-0 translate-y-3"
            visible="opacity-100 translate-y-0"
            duration="duration-800"
            delay={250}
          >
            <p>{d.paragraph2}</p>
          </Reveal>
          <div className="grid grid-cols-3 gap-6 md:gap-0 mb-12 py-4 justify-center items-center text-center">
            {stats.map((stat) => (
              <div key={stat.label2}>
                <Reveal
                  className="text-center px-6"
                  hidden="opacity-0 translate-y-5"
                  visible="opacity-100 translate-y-0"
                  duration="duration-600"
                  delay={stat.delay}
                >
                  <p className="font-bold text-xl sm:text-xl md:text-5xl lg:text-7xl text-[#1b3a3a] mb-2 leading-none tracking-tight">
                    <Counter
                      value={stat.value}
                      suffix={stat.suffix}
                      locale={locale}
                      delay={stat.delay}
                    />
                  </p>
                  <p className="font-semibold text-[10px] md:text-xs text-[#4a6060] tracking-[3px] uppercase leading-relaxed text-center">
                    {stat.label1}
                    <br />
                    {stat.label2}
                  </p>
                </Reveal>
              </div>
            ))}
          </div>
          <Reveal
            hidden="opacity-0 translate-y-3"
            visible="opacity-100 translate-y-0"
            duration="duration-800"
            delay={400}
          >
            <a
              className="inline-flex items-center gap-2.5 font-bold text-xs text-white bg-[#C8956C] no-underline tracking-[3px] uppercase px-9 py-4 transition-all duration-200 hover:bg-[#b8845c] hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#C8956C]/35"
              href={contactCta}
            >
              {d.cta}
              <svg viewBox="0 0 16 10" fill="none" width="16" height="10">
                <path
                  d="M1 5H15M15 5L11 1M15 5L11 9"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </Reveal>
        </div>
      </section>
      <div className="md:hidden relative w-full h-100">
        <img
          alt={d.mobileImageAlt}
          className="object-cover absolute inset-0 w-full h-full"
          src={`${IMG}/investitor-aura-mob.jpg`}
        />
        <div className="absolute top-0 left-0 right-0 h-34 bg-linear-to-b from-white to-transparent pointer-events-none" />
      </div>
    </div>
  );
}