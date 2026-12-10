import type { ReactNode } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import type { Locale } from "@/lib/aura/nav";
import { ContactForm } from "../ContactForm";
import { Reveal } from "../Reveal";

// NOTE: the source keeps these literals in Serbian on BOTH locales (the EN
// contact page renders the same SR heading/labels) — reproduced faithfully.
const heading = (
  <>
    Zakažite privatnu
    <br />
    prezentaciju
  </>
);

const addressLines = ["Gostivarska 32/21,", "11010 Voždovac"];
const phoneLines = ["+381 61 20 30 600", "+381 64 3133 336", "+381 62 340 947"];
const emailLines = ["nekretnine@fineliving.rs", "office@fineliving.rs", "finansije@fineliving.rs"];

const iconCircleClass =
  "w-14 h-14 rounded-full bg-[#f5ede3] flex items-center justify-center text-[#C8956C]";

function InfoCard({
  delay,
  label,
  icon,
  lines,
}: {
  delay: number;
  label: string;
  icon: ReactNode;
  lines: string[];
}) {
  return (
    <Reveal
      className="flex flex-col items-center gap-3"
      hidden="opacity-0 translate-y-6"
      visible="opacity-100 translate-y-0"
      duration="duration-700"
      delay={delay}
    >
      <div className={iconCircleClass}>{icon}</div>
      <p className="text-xs font-bold tracking-[3px] text-[#1b3a3a] uppercase">{label}</p>
      <div className="w-6 h-px bg-[#C8956C]" />
      <div className="flex flex-col gap-0.5">
        {lines.map((line) => (
          <p key={line} className="text-sm text-[#4a5a55]">
            {line}
          </p>
        ))}
      </div>
    </Reveal>
  );
}

export function KontaktSections({ locale }: { locale: Locale }) {
  const d = dictionary[locale];

  return (
    <div className="relative overflow-x-hidden bg-[url('/sites/auravozdovac/images/kontatk-page.jpg')] md:bg-[url('/sites/auravozdovac/images/slika-kontakt.jpg')] bg-cover bg-center">
      {/* HERO + FORM */}
      <section className="relative min-h-screen flex items-center justify-center">
        <Reveal
          className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-12 lg:px-20 pt-20 md:py-20"
          hidden="opacity-0 translate-y-8"
          visible="opacity-100 translate-y-0"
          duration="duration-700"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 md:gap-12 items-start pt-10 md:pt-0">
            <div className="text-[#1b3a3a] md:text-white lg:hidden">
              <p className="text-xs text-[#C8956C] font-semibold tracking-[4px] uppercase mb-3 hidden md:block">
                {d.stanovi.label}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight mb-2 md:mb-6">
                {heading}
              </h1>
              <div className="w-10 h-0.5 bg-[#C8956C] mb-2 md:mb-6" />
              <p className="text-sm leading-relaxed max-w-md text-white md:text-white/80">
                Registrujte interesovanje za projekat{" "}
                <span className="font-semibold">AURA VOŽDOVAC</span>.
              </p>
            </div>
            <div className="bg-transparent lg:pt-10 pb-160 md:pb-0 lg:col-start-2">
              <div className="hidden lg:block text-white mb-8 lg:max-w-md lg:mx-auto">
                <p className="text-xs text-[#C8956C] font-semibold tracking-[4px] uppercase mb-3">
                  {d.stanovi.label}
                </p>
                <h1 className="text-4xl lg:text-5xl font-semibold leading-tight mb-6">{heading}</h1>
                <div className="w-10 h-0.5 bg-[#C8956C] mb-6" />
                <p className="text-sm leading-relaxed max-w-md text-white/80">
                  Registrujte interesovanje za projekat{" "}
                  <span className="font-semibold">AURA VOŽDOVAC</span>.
                </p>
              </div>
              <ContactForm locale={locale} />
            </div>
          </div>
        </Reveal>
      </section>

      {/* INFO CARDS */}
      <section className="relative pb-20">
        <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-10 text-center px-6">
          <InfoCard
            delay={0}
            label="ADRESA"
            lines={addressLines}
            icon={
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
              </svg>
            }
          />
          <InfoCard
            delay={120}
            label="TELEFON"
            lines={phoneLines}
            icon={
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
              </svg>
            }
          />
          <InfoCard
            delay={240}
            label="EMAIL"
            lines={emailLines}
            icon={
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
              </svg>
            }
          />
        </div>
      </section>
    </div>
  );
}