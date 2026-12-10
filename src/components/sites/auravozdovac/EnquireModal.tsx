"use client";

import { useEffect, useState, type FormEvent } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import type { Locale } from "@/lib/aura/nav";

type EnquireModalProps = {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  /** Unit id (e.g. "A-405") — when set, the interest note names this unit. */
  apartment?: string;
};

/**
 * "Registrujte se" right-side drawer with the interest form — structure and
 * classes ported from the source's enquireForm modal (full-width on mobile,
 * 30rem panel on sm+, green-texture background, ✕ header row).
 * The source redirects to /hvala on success; this clone shows the success
 * message in place (the /hvala route serves the homepage shell upstream).
 */
export function EnquireModal({ open, onClose, locale, apartment }: EnquireModalProps) {
  const d = dictionary[locale].enquireForm;
  const [fields, setFields] = useState({
    firstName: "",
    lastName: "",
    email: "",
    note: false,
    consent: false,
  });
  const [status, setStatus] = useState<"idle" | "sending" | "success">("idle");
  const [error, setError] = useState("");

  // Escape closes the panel (keyboard users / standard dialog behaviour).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const inputClass =
    "w-full bg-white px-4 py-3 text-black border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#7c7c50]";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fields.consent) {
      setError(d.errors.consentRequired);
      return;
    }
    setError("");
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "enquire", ...fields, apartment: apartment ?? null, locale }),
      });
      if (!res.ok) throw new Error("request failed");
      setStatus("success");
    } catch {
      setStatus("idle");
      setError(d.errors.generic);
    }
  }

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/50 z-[10000] transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 right-0 h-full w-full sm:w-120 bg-[url('/sites/auravozdovac/images/green-texture.jpg')] bg-cover bg-center bg-repeat z-[10001] overflow-y-auto md:min-h-screen transition-transform duration-500 ease-[cubic-bezier(0.25,0.1,0.25,1)] ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={d.title}
      >
        <div className="flex items-center justify-end px-6 py-4 border-b border-white/80">
          <button
            onClick={onClose}
            className="text-white hover:opacity-60 text-2xl"
            aria-label={d.close}
          >
            ✕
          </button>
        </div>
        <div className="p-6">
          {status === "success" ? (
            <div className="text-white">
              <p className="mb-6 leading-relaxed">{d.successMessage}</p>
              <button
                onClick={onClose}
                className="w-full bg-white text-[#00162f] py-3 tracking-widest"
              >
                {d.close}
              </button>
            </div>
          ) : (
            <>
              <h2 className="text-white text-xl font-bold tracking-[2px] uppercase mb-3">
                {d.title}
              </h2>
              <p className="text-white/80 text-sm leading-relaxed mb-6">{d.intro}</p>
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label className="text-white text-sm flex gap-2 items-start">
                  <input
                    type="checkbox"
                    checked={fields.note}
                    onChange={(e) => setFields({ ...fields, note: e.target.checked })}
                    className="mt-1 shrink-0"
                  />
                  <span>
                    {apartment
                      ? d.noteWithApartment.replace("{apartment}", apartment)
                      : d.noteDefault}
                  </span>
                </label>
                <input
                  required
                  name="firstName"
                  placeholder={d.placeholders.firstName}
                  value={fields.firstName}
                  onChange={(e) => setFields({ ...fields, firstName: e.target.value })}
                  className={inputClass}
                />
                <input
                  required
                  name="lastName"
                  placeholder={d.placeholders.lastName}
                  value={fields.lastName}
                  onChange={(e) => setFields({ ...fields, lastName: e.target.value })}
                  className={inputClass}
                />
                <input
                  required
                  type="email"
                  name="email"
                  placeholder={d.placeholders.email}
                  value={fields.email}
                  onChange={(e) => setFields({ ...fields, email: e.target.value })}
                  className={inputClass}
                />
                <label className="text-white text-sm flex gap-2 items-start">
                  <input
                    type="checkbox"
                    checked={fields.consent}
                    onChange={(e) => setFields({ ...fields, consent: e.target.checked })}
                    className="mt-1 shrink-0"
                  />
                  <span>{d.consent}</span>
                </label>
                {/* Empty Turnstile container, as in the source SSR markup — the
                    domain-locked sitekey would render an error box off-domain. */}
                <div aria-hidden="true" />
                {error && <p className="text-red-300 text-sm">{error}</p>}
                <button
                  type="submit"
                  disabled={status === "sending"}
                  className="w-full bg-white text-[#00162f] py-3 tracking-widest disabled:opacity-50"
                >
                  {status === "sending" ? d.submitting : d.submit}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </>
  );
}