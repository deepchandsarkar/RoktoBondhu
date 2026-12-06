import { createContext, useCallback, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);
const META = { light: "#faf6f5", dark: "#120d0e" };

function readSaved() {
  try {
    const v = localStorage.getItem("theme");
    return v === "dark" || v === "light" ? v : null;
  } catch {
    return null;
  }
}

function apply(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META[theme]);
}

export function ThemeProvider({ children }) {
  // index.html already set data-theme before React loaded, so start from that
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");

  useEffect(() => apply(theme), [theme]);

  // Sync: another tab switched theme, or the OS theme changed (when the user never picked one)
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "theme" && (e.newValue === "dark" || e.newValue === "light")) setTheme(e.newValue);
    };
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = (e) => !readSaved() && setTheme(e.matches ? "dark" : "light");

    window.addEventListener("storage", onStorage);
    mq.addEventListener?.("change", onSystem);
    return () => {
      window.removeEventListener("storage", onStorage);
      mq.removeEventListener?.("change", onSystem);
    };
  }, []);

  // Pass the click event to get a circular reveal from the button
  const toggleTheme = useCallback(
    (event) => {
      const next = theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("theme", next);
      } catch {
        // storage blocked: still switches for this visit
      }

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const root = document.documentElement;

      if (!document.startViewTransition || reduce) {
        root.classList.add("theme-fade");
        apply(next);
        setTheme(next);
        setTimeout(() => root.classList.remove("theme-fade"), 450);
        return;
      }

      const x = event?.clientX ?? window.innerWidth - 40;
      const y = event?.clientY ?? 30;
      const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

      root.dataset.vt = "theme"; // page slide is switched off while the theme circle runs
      const t = document.startViewTransition(() => {
        apply(next);
        setTheme(next);
      });
      t.finished.finally(() => delete root.dataset.vt);
      t.ready
        .then(() =>
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 550, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" }
          )
        )
        .catch(() => {});
    },
    [theme]
  );

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
