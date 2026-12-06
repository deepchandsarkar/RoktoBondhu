import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

// Marks every .reveal element with data-shown when it scrolls into view (CSS fades it in).
// A data attribute is used instead of a class on purpose: React rewrites className when a
// component re-renders (e.g. the gallery on hover), which would wipe a class and hide the element.
// Stagger: style={{ "--i": index }}
export default function RevealObserver() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const show = (el, instant) => {
      if (instant) el.dataset.instant = "";
      el.dataset.shown = "";
    };

    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach((el) => show(el, true));
      return;
    }

    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            show(entry.target);
            io.unobserve(entry.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    // Already on screen when the page opens: show at once, the page slide is the animation
    document.querySelectorAll(".reveal:not([data-shown])").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) show(el, true);
    });

    const scan = () => document.querySelectorAll(".reveal:not([data-shown])").forEach((el) => io.observe(el));
    scan();

    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  return null;
}
