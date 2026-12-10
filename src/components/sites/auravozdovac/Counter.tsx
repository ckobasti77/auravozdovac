"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/aura/nav";

type CounterProps = {
  value: number;
  suffix?: string;
  /** Stagger delay in milliseconds before counting starts. */
  delay?: number;
  locale: Locale;
  className?: string;
};

const DURATION_MS = 1600;

/**
 * Count-up number replicating the source site's stat counters
 * (o-nama: 5 / 165 / 15.000+, home: 3 / 200+ / 300+). Locale-aware formatting:
 * sr-RS renders 15.000, en-US renders 15,000.
 */
export function Counter({ value, suffix = "", delay = 0, locale, className }: CounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);
  const [started, setStarted] = useState(
    () => typeof window === "undefined" || typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || started) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setStarted(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [started]);

  useEffect(() => {
    if (!started) return;
    let raf = 0;
    const timeout = window.setTimeout(() => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - t0) / DURATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCount(Math.round(eased * value));
        if (progress < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      window.clearTimeout(timeout);
      cancelAnimationFrame(raf);
    };
  }, [started, value, delay]);

  const formatted = new Intl.NumberFormat(locale === "sr" ? "sr-RS" : "en-US").format(count);

  return (
    <span ref={ref} className={className}>
      {formatted}
      {suffix}
    </span>
  );
}