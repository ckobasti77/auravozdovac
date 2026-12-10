"use client";

import { useState, type FormEvent } from "react";
import { dictionary } from "@/lib/aura/dictionary";
import type { Locale } from "@/lib/aura/nav";

const inputClass =
  "w-full bg-white px-4 py-3 text-black border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#7c7c50]";

/**
 * Contact-page form (simpleContact) — field names match the source
 * (customerFirstName, customerLastName, customerPrimaryEmail, customerPhone,
 * content). The source uses react-international-phone for the phone field;
 * this clone uses a plain tel input with the same styling (disclosed in
 * page-brief.md). Submits to the local /api/contact stub.
 */
export function ContactForm({ locale }: { locale: Locale }) {
  const d = dictionary[locale].simpleContact;
  const [fields, setFields] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    message: "",
    consent1: false,
    consent2: false,
  });
  const [status, setStatus] = useState<"idle" | "sending" | "success">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!/^\+?[\d\s()-]{6,}$/.test(fields.phone.trim())) {
      setError(d.messages.phoneRequired);
      return;
    }
    if (!fields.consent1) {
      setError(d.messages.consentRequired);
      return;
    }
    setError("");
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "contact",
          customerFirstName: fields.firstName,
          customerLastName: fields.lastName,
          customerPrimaryEmail: fields.email,
          customerPhone: fields.phone,
          content: fields.message,
          marketingConsent: fields.consent2,
          locale,
        }),
      });
      if (!res.ok) throw new Error("request failed");
      setStatus("success");
    } catch {
      setStatus("idle");
      setError(d.messages.genericError);
    }
  }

  if (status === "success") {
    return <p className="text-white text-center py-8">{d.messages.success}</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 max-w-md mx-auto">
      <div className="flex flex-col md:flex-row gap-3">
        <input
          required
          name="customerFirstName"
          placeholder={d.placeholders.firstName}
          value={fields.firstName}
          onChange={(e) => setFields({ ...fields, firstName: e.target.value })}
          className={inputClass}
        />
        <input
          required
          name="customerLastName"
          placeholder={d.placeholders.lastName}
          value={fields.lastName}
          onChange={(e) => setFields({ ...fields, lastName: e.target.value })}
          className={inputClass}
        />
      </div>
      <input
        required
        type="email"
        name="customerPrimaryEmail"
        placeholder={d.placeholders.email}
        value={fields.email}
        onChange={(e) => setFields({ ...fields, email: e.target.value })}
        className={inputClass}
      />
      <input
        required
        type="tel"
        name="customerPhone"
        placeholder="+381"
        value={fields.phone}
        onChange={(e) => setFields({ ...fields, phone: e.target.value })}
        className={inputClass}
      />
      <textarea
        required
        name="content"
        placeholder={d.placeholders.message}
        value={fields.message}
        onChange={(e) => setFields({ ...fields, message: e.target.value })}
        className={`${inputClass} h-32`}
      />
      <label className="text-white text-sm flex gap-2">
        <input
          type="checkbox"
          checked={fields.consent1}
          onChange={(e) => setFields({ ...fields, consent1: e.target.checked })}
        />
        {d.consent1}
      </label>
      <label className="text-white text-sm flex gap-2">
        <input
          type="checkbox"
          checked={fields.consent2}
          onChange={(e) => setFields({ ...fields, consent2: e.target.checked })}
        />
        {d.consent2}
      </label>
      {/* Source markup keeps an empty div here (its Turnstile widget container).
          The source sitekey is domain-locked, so rendering it off-domain shows a
          Cloudflare error box — the clone keeps the empty container instead. */}
      <div aria-hidden="true" />
      {error && <p className="text-red-300 text-sm">{error}</p>}
      <button
        type="submit"
        disabled={status === "sending"}
        className="bg-[#C8956C] text-white font-semibold py-3 rounded-md w-full hover:bg-[#072d2c] disabled:opacity-50"
      >
        {status === "sending" ? d.submitting : d.submit}
      </button>
    </form>
  );
}