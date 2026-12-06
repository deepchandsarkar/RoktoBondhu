import { useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";

const TITLES = {
  "/": "Donate blood, save lives",
  "/find-donors": "Find Donors",
  "/events": "Events",
  "/how-it-works": "How It Works",
  "/about": "About",
  "/emergency": "Emergency Request",
  "/login": "Log in",
  "/register": "Register",
  "/profile": "My Profile",
  "/donor-requests": "Requests For Me",
  "/create-request": "Create Request",
  "/my-requests": "My Requests",
  "/my-events": "My Events",
  "/admin": "Admin · Dashboard",
  "/admin/users": "Admin · Users",
  "/admin/events": "Admin · Events",
  "/admin/requests": "Admin · Requests",
};

function titleFor(p) {
  const t = TITLES[p] ||
    (p.startsWith("/events/") ? "Event" : p.startsWith("/donors/") ? "Donor" : p.startsWith("/track/") ? "Request Status" : "");
  return t ? `${t} · RoktoBondhu` : "RoktoBondhu";
}

// Page order, same as the navbar. Moving right slides left, moving back slides right.
const ORDER = ["/", "/find-donors", "/events", "/how-it-works", "/about"];
const ADMIN_ORDER = ["/admin", "/admin/users", "/admin/events", "/admin/requests"];

function rank(path) {
  if (path.startsWith("/admin")) {
    const i = ADMIN_ORDER.indexOf(path);
    return i === -1 ? 0 : i;
  }
  const exact = ORDER.indexOf(path);
  if (exact !== -1) return exact;
  if (path.startsWith("/donors/")) return 1.5; // donor page sits "after" Find Donors
  if (path.startsWith("/events/")) return 2.5; // event page sits "after" Events
  return ORDER.length; // everything else (login, profile, emergency...) slides in from the right
}

export const directionBetween = (from, to) => (rank(to) < rank(from) ? "back" : "forward");

const canAnimate = () =>
  typeof document !== "undefined" &&
  "startViewTransition" in document &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
  One transition for every page change:
  - Browsers with View Transitions (Chrome, Edge, Safari 18+): the pages behave like one long
    strip in navbar order. The old page slides out and the new one slides in right next to it,
    in the direction of travel. The navbar stays still. (Animation lives in index.css.)
  - Other browsers, and back/forward buttons: the new page slides in from the same side.
  It works by catching clicks on internal links before React Router handles them.
*/
export default function RouteEffects() {
  const location = useLocation();
  const navigate = useNavigate();
  const prevPath = useRef(location.pathname);

  // Intercept internal link clicks and wrap the navigation in a view transition
  useEffect(() => {
    if (!canAnimate()) return;

    function onClick(e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.noTransition !== undefined) return;

      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const to = url.pathname + url.search + url.hash;
      const from = window.location.pathname;
      if (url.pathname === from) return; // same page: let the router handle it normally

      e.preventDefault();
      const root = document.documentElement;
      root.dataset.nav = directionBetween(from, url.pathname);
      window.__vtNav = true; // tell the fallback below not to animate again

      const t = document.startViewTransition(() => {
        flushSync(() => navigate(to));
        window.scrollTo({ top: 0, left: 0, behavior: "instant" }); // instant: html has smooth scrolling
      });
      t.finished.finally(() => {
        delete root.dataset.nav;
        window.__vtNav = false;
      });
    }

    document.addEventListener("click", onClick, true); // capture: runs before <Link> handles it
    return () => document.removeEventListener("click", onClick, true);
  }, [navigate]);

  // Every route change: title, scroll, and the fallback slide when no view transition ran
  useLayoutEffect(() => {
    const from = prevPath.current;
    const to = location.pathname;
    prevPath.current = to;
    document.title = titleFor(to);
    if (from === to) return;

    if (!window.__vtNav) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" }); // instant: html has smooth scrolling
      const view = document.querySelector(".route-view");
      if (view && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const dir = directionBetween(from, to);
        view.classList.remove("enter-forward", "enter-back");
        void view.offsetWidth; // restart the animation
        view.classList.add(`enter-${dir}`);
      }
    }
  }, [location.pathname]);

  return null;
}
