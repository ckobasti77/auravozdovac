"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type RevealProps = {
  children?: ReactNode;
  /** Classes always applied to the wrapper. */
  className?: string;
  /** Classes applied while the element is out of view. */
  hidden?: string;
  /** Classes applied once the element scrolls into view. */
  visible?: string;
  /** Tailwind transition-duration utility. */
  duration?: string;
  /** Transition delay in milliseconds (stagger). */
  delay?: number;
};

/**
 * Scroll-reveal wrapper replicating the source site's IntersectionObserver
 * pattern: elements start with an `opacity-0 translate-*` class set and the
 * observer swaps in the visible classes (transition-all handles the motion).
 */
export function Reveal({
  children,
  className = "",
  hidden = "opacity-0 translate-y-6",
  visible = "opacity-100 translate-y-0",
  duration = "duration-700",
  delay = 0,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Always start hidden: the server and the hydrating client must render the
  // same classes (a window check here caused a hydration mismatch on "/").
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShown(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);

  return (
    <div
      ref={ref}
      className={`transition-all ${duration} ${shown ? visible : hidden} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}