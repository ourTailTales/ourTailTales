"use client";

import { useEffect } from "react";

/**
 * The landing page's scroll motion: what makes `ott-reveal` elements rise
 * into place as they come into view, and the hero's layers drift apart as
 * it scrolls away (`--hero-scroll`). The looks are in `globals.css`.
 *
 * Nothing is hidden until this has run, after the page has hydrated, so the
 * page as served (and without scripts) shows everything. Whatever is already
 * on screen by then is simply marked shown; only what is still below waits,
 * unseen, to rise in. With reduced motion nothing is marked and nothing waits.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.documentElement;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-in", "");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    const fold = window.innerHeight * 0.92;
    document.querySelectorAll(".ott-reveal:not([data-in])").forEach((node) => {
      const box = node.getBoundingClientRect();
      if (box.top < fold && box.bottom > 0) node.setAttribute("data-in", "");
      else observer.observe(node);
    });
    root.setAttribute("data-ott-motion", "");

    // The hero's depth, only while it is on screen, at most once a frame.
    const hero = document.querySelector<HTMLElement>("[data-hero]");
    let frame = 0;
    let last = -1;
    const paint = (): void => {
      frame = 0;
      const y = Math.min(window.scrollY, window.innerHeight * 1.2);
      if (!hero || y === last) return;
      last = y;
      hero.style.setProperty("--hero-scroll", y.toFixed(1));
    };
    const onScroll = (): void => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    if (hero) {
      paint();
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    return () => {
      observer.disconnect();
      root.removeAttribute("data-ott-motion");
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
