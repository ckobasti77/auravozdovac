import Link from "next/link";
import { dictionary } from "@/lib/aura/dictionary";
import { IMG, homeHref, type Locale } from "@/lib/aura/nav";

const instagramPath =
  "M224.1 141c-63.6 0-114.9 51.3-114.9 114.9s51.3 114.9 114.9 114.9S339 319.5 339 255.9 287.7 141 224.1 141zm0 189.6c-41.1 0-74.7-33.5-74.7-74.7s33.5-74.7 74.7-74.7 74.7 33.5 74.7 74.7-33.6 74.7-74.7 74.7zm146.4-194.3c0 14.9-12 26.8-26.8 26.8-14.9 0-26.8-12-26.8-26.8s12-26.8 26.8-26.8 26.8 12 26.8 26.8zm76.1 27.2c-1.7-35.9-9.9-67.7-36.2-93.9-26.2-26.2-58-34.4-93.9-36.2-37-2.1-147.9-2.1-184.9 0-35.8 1.7-67.6 9.9-93.9 36.1s-34.4 58-36.2 93.9c-2.1 37-2.1 147.9 0 184.9 1.7 35.9 9.9 67.7 36.2 93.9s58 34.4 93.9 36.2c37 2.1 147.9 2.1 184.9 0 35.9-1.7 67.7-9.9 93.9-36.2 26.2-26.2 34.4-58 36.2-93.9 2.1-37 2.1-147.9 0-184.8zM398.8 388c-7.8 19.6-22.9 34.7-42.6 42.6-29.5 11.7-99.5 9-132.1 9s-102.7 2.6-132.1-9c-19.6-7.8-34.7-22.9-42.6-42.6-11.7-29.5-9-99.5-9-132.1s-2.6-102.7 9-132.1c7.8-19.6 22.9-34.7 42.6-42.6 29.5-11.7 99.5-9 132.1-9s102.7-2.6 132.1 9c19.6 7.8 34.7 22.9 42.6 42.6 11.7 29.5 9 99.5 9 132.1s2.7 102.7-9 132.1z";
const facebookPath =
  "M279.14 288l14.22-92.66h-88.91v-60.13c0-25.35 12.42-50.06 52.24-50.06h40.42V6.26S260.43 0 225.36 0c-73.22 0-121.08 44.38-121.08 124.72v70.62H22.89V288h81.39v224h100.17V288z";
const youtubePath =
  "M549.655 124.083c-6.281-23.65-24.787-42.276-48.284-48.597C458.781 64 288 64 288 64S117.22 64 74.629 75.486c-23.497 6.322-42.003 24.947-48.284 48.597-11.412 42.867-11.412 132.305-11.412 132.305s0 89.438 11.412 132.305c6.281 23.65 24.787 41.5 48.284 47.821C117.22 448 288 448 288 448s170.78 0 213.371-11.486c23.497-6.321 42.003-24.171 48.284-47.821 11.412-42.867 11.412-132.305 11.412-132.305s0-89.438-11.412-132.305zm-317.51 213.508V175.185l142.739 81.205-142.739 81.201z";

const socialClass =
  "w-10 h-10 flex items-center justify-center border border-[#C8956C]/30 text-white/60 hover:border-[#C8956C] hover:text-[#C8956C] hover:bg-[#C8956C]/10 transition-all duration-200";
const contactLinkClass =
  "flex items-center gap-2.5 text-[13px] text-white/75 hover:text-[#C8956C] transition-colors duration-200";

export function Footer({ locale }: { locale: Locale }) {
  const d = dictionary[locale].footer;
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#2e000b]">
      <div className="max-w-7xl mx-auto px-8 pt-16 pb-12 grid gap-12 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link className="inline-flex flex-col items-start" href={homeHref(locale)}>
            <img
              alt="Aura Logo"
              loading="lazy"
              width={220}
              height={80}
              decoding="async"
              className="w-[60%] h-auto"
              src={`${IMG}/big-aura-logo.svg`}
            />
          </Link>
        </div>
        <div>
          <h4 className="text-[10px] font-bold text-[#C8956C] tracking-[3px] uppercase mb-5">
            {d.links.location}
          </h4>
          <div className="mb-5">
            <p className="text-[11px] font-semibold text-white/70 tracking-[1.5px] uppercase mb-2">
              {d.hoursTitle}
            </p>
            <p className="text-[12px] text-white/50 mb-1 leading-[1.7] tracking-[0.5px]">
              {d.hoursLine}
            </p>
          </div>
        </div>
        <div>
          <h4 className="text-[10px] font-bold text-[#C8956C] tracking-[3px] uppercase mb-5">
            {d.contactTitle}
          </h4>
          <div className="flex flex-col gap-3">
            <a href="tel:+381****0600" className={contactLinkClass}>
              +381 61 20 30 600
            </a>
            <a href="tel:+381****3336" className={contactLinkClass}>
              +381 64 3133 336
            </a>
            <a href="mailto:nekretnine@fineliving.rs" className={contactLinkClass}>
              nekretnine@fineliving.rs
            </a>
            <a
              href="https://maps.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 text-[13px] text-white/75 hover:text-[#C8956C] transition-colors duration-200 leading-6"
            >
              {d.address} <br />
              {d.addressCity}
            </a>
          </div>
        </div>
        <div>
          <h4 className="text-[10px] font-bold text-[#C8956C] tracking-[3px] uppercase mb-5">
            {d.followTitle}
          </h4>
          <div className="flex gap-3">
            <a
              href="https://www.instagram.com/aura.vozdovac/"
              target="_blank"
              rel="noopener noreferrer"
              className={socialClass}
            >
              <svg
                stroke="currentColor"
                fill="currentColor"
                strokeWidth="0"
                viewBox="0 0 448 512"
                height="18"
                width="18"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d={instagramPath} />
              </svg>
            </a>
            <a href="#" className={socialClass} aria-label="Facebook">
              <svg
                stroke="currentColor"
                fill="currentColor"
                strokeWidth="0"
                viewBox="0 0 320 512"
                height="18"
                width="18"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d={facebookPath} />
              </svg>
            </a>
            <a href="#" className={socialClass} aria-label="YouTube">
              <svg
                stroke="currentColor"
                fill="currentColor"
                strokeWidth="0"
                viewBox="0 0 576 512"
                height="18"
                width="18"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d={youtubePath} />
              </svg>
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-8 py-5 text-center">
          <p className="text-[11px] text-white/70 tracking-[0.5px] text-center">
            © {year} Aura Voždovac. {d.rights} <br />
            {d.designedBy}
            <a
              href="https://onreman.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white"
            >
              Onreman
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}