import { dictionary } from "@/lib/aura/dictionary";
import { ICONS, IMG, type Locale } from "@/lib/aura/nav";
import { Reveal } from "../Reveal";

type NearbyKey = Exclude<
  keyof (typeof dictionary)["sr"]["lokacija"]["nearby"],
  "title"
>;

const nearbyLeft: { key: NearbyKey; icon: string; min: string }[] = [
  { key: "vrtic", icon: "igraliste.svg", min: "3 min" },
  { key: "kafic", icon: "kafic.svg", min: "3 min" },
  { key: "bolnica", icon: "bolnica.svg", min: "5 min" },
  { key: "market", icon: "market.svg", min: "2 min" },
  { key: "saobracajni", icon: "fakultet.svg", min: "5 min" },
];

const nearbyRight: { key: NearbyKey; icon: string; min: string }[] = [
  { key: "skola", icon: "skola.svg", min: "7 min" },
  { key: "suma", icon: "suma.svg", min: "8 min" },
  { key: "visoka", icon: "fakultet.svg", min: "8 min" },
  { key: "fon", icon: "fakultet.svg", min: "9 min" },
  { key: "fpn", icon: "fakultet.svg", min: "9 min" },
];

const cards = [
  { src: `${IMG}/vrtici-skole-aura.jpg`, labelKey: "skole" as const },
  { src: `${IMG}/lokacija-banjicka.jpg`, labelKey: "suma" as const },
  { src: `${IMG}/lokacija-trzni.jpg`, labelKey: "trzni" as const },
];

function NearbyRow({
  item,
  label,
  delay,
}: {
  item: { key: NearbyKey; icon: string; min: string };
  label: string;
  delay: number;
}) {
  return (
    <Reveal
      className="group flex items-center gap-3 py-3 border-b border-white/[0.07] cursor-default"
      hidden="opacity-0 -translate-x-3"
      visible="opacity-100 translate-x-0"
      duration="duration-500"
      delay={delay}
    >
      <div className="relative shrink-0 w-8 h-8 transition-all duration-300 scale-100">
        <img
          alt=""
          className="object-contain transition-opacity duration-300 opacity-100 absolute inset-0 w-full h-full"
          src={`${ICONS}/${item.icon}`}
        />
      </div>
      <span className="flex-1 text-xs sm:text-sm text-white/75 font-semibold tracking-[1.5px] uppercase leading-snug whitespace-pre-line">
        {label}
      </span>
      <div className="shrink-0 w-8 h-px bg-white/15" />
      <span className="shrink-0 text-xs sm:text-sm font-bold tracking-wider transition-colors duration-300 text-white/75">
        {item.min}
      </span>
    </Reveal>
  );
}

export function LokacijaSections({ locale }: { locale: Locale }) {
  const d = dictionary[locale].lokacija;

  return (
    <>
      {/* HERO IMAGE */}
      <section className="relative w-full mt-18 overflow-hidden">
        <div className="relative h-[55vw] min-h-72 max-h-[110vh]">
          <img
            alt={d.hero.alt}
            className="object-cover object-center absolute inset-0 w-full h-full"
            src={`${IMG}/aura-vozdovac-lokacija.jpg`}
          />
          <div className="absolute inset-0 bg-linear-to-b from-black/10 via-transparent to-black/25" />
        </div>
        <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-none">
          <svg viewBox="0 0 1440 320" preserveAspectRatio="none" className="w-full h-16 sm:h-20 md:h-28">
            <path
              d="M0,60 C220,140 380,0 560,30 C760,75 850,290 1040,290 C1180,290 1280,80 1440,110 L1440,320 L0,320 Z"
              fill="#f5ede3"
            />
          </svg>
        </div>
      </section>

      {/* TROŠARINA */}
      <section className="bg-linear-to-b from-[#f5ede3] via-[#faf6f0] to-white pt-10 pb-16 md:py-16 px-6 sm:px-12 text-center">
        <Reveal className="max-w-4xl mx-auto" duration="duration-700">
          <h1 className="font-semibold text-4xl sm:text-5xl md:text-6xl lg:text-7xl text-[#1b3a3a] mb-3 tracking-[4px] uppercase">
            {d.title}
          </h1>
          <div className="w-12 h-0.5 bg-[#C8956C] mx-auto mb-7" />
          <p className="text-sm sm:text-base text-[#4a5a55] leading-relaxed max-w-2xl mx-auto">
            {d.description}
          </p>
        </Reveal>
      </section>

      {/* MAP + U BLIZINI */}
      <section className="bg-white py-4 pb-4 flex justify-center">
        <div className="w-full max-w-7xl px-2 sm:px-12">
          <div className="w-full">
            <div className="flex justify-center mb-3">
              <a
                href="https://www.google.com/maps/search/Tro%C5%A1arina+Vo%C5%BEdovac+Beograd"
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2 rounded-full bg-[#1b3a3a] text-white text-xs sm:text-sm font-semibold tracking-[2px] uppercase hover:bg-[#C8956C] transition-colors"
              >
                {d.map.showGoogle}
              </a>
            </div>
            <img
              src={`${IMG}/mapa-lokacije-aura.png`}
              alt={d.map.alt}
              className="w-full h-[500px] md:h-[600px] object-cover object-center block"
            />
          </div>
          <Reveal className="w-full" delay={100} duration="duration-700">
            <div className="bg-[#1b3a3a] rounded-b-md py-8 sm:py-10 px-6 sm:px-12">
              <h3 className="text-xs sm:text-sm text-white font-bold tracking-[4px] uppercase mb-6 pb-4 border-b border-white/10">
                {d.nearby.title}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12">
                <div>
                  {nearbyLeft.map((item, i) => (
                    <NearbyRow key={item.key} item={item} label={d.nearby[item.key]} delay={i * 60} />
                  ))}
                </div>
                <div>
                  {nearbyRight.map((item, i) => (
                    <NearbyRow
                      key={item.key}
                      item={item}
                      label={d.nearby[item.key]}
                      delay={(nearbyLeft.length + i) * 60}
                    />
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* BODY TEXT */}
      <section className="bg-linear-to-b from-white to-[#faf6f0] px-6 sm:px-12 py-16">
        <Reveal className="max-w-3xl mx-auto text-center" hidden="opacity-0 translate-y-5" duration="duration-700">
          <p className="text-xs sm:text-base text-[#4a5a55] leading-relaxed mb-4">{d.body1}</p>
          <p className="text-xs sm:text-base text-[#4a5a55] leading-relaxed">{d.body2}</p>
        </Reveal>
      </section>

      {/* CARDS */}
      <section className="bg-linear-to-b from-[#faf6f0] to-[#f5dbce] px-6 sm:px-12 pb-24">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {cards.map((card, i) => (
            <Reveal
              key={card.src}
              className="relative overflow-hidden rounded-sm aspect-3/4 cursor-pointer shadow-md group"
              hidden="opacity-0 translate-y-4"
              visible="opacity-100 translate-y-0"
              duration="duration-700"
              delay={i * 120}
            >
              <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
                <img
                  alt={d.cards[card.labelKey]}
                  className="object-cover absolute inset-0 w-full h-full"
                  src={card.src}
                />
              </div>
              <div className="absolute inset-0 transition-opacity duration-500 bg-linear-to-t from-[#1b3a3a]/90 via-[#1b3a3a]/20 to-transparent opacity-80" />
              <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6">
                <p className="text-xs sm:text-sm text-white font-bold tracking-[3px] uppercase">
                  {d.cards[card.labelKey]}
                </p>
                <div className="mt-1.5 h-px bg-[#C8956C] transition-all duration-300 w-0 group-hover:w-full" />
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}