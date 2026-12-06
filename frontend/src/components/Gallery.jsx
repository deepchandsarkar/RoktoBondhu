import { useCallback, useEffect, useRef, useState } from "react";
import { GALLERY } from "../data/gallery.js";

const INTERVAL = 4500; // milliseconds each photo stays on screen

// Auto-playing slideshow: pauses on hover/touch, arrows, dots, swipe and arrow keys.
// variant="hero" = compact version that sits next to the hero text on Home
export default function Gallery({ variant }) {
  const hero = variant === "hero";
  const count = GALLERY.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  const go = useCallback((i) => setIndex((i + count) % count), [count]);

  // Move to the next photo every few seconds (restarts after every change)
  useEffect(() => {
    if (paused || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL);
    return () => clearTimeout(timer);
  }, [index, paused, count]);

  if (count === 0) return null;

  function onTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
    setPaused(true);
  }

  function onTouchEnd(e) {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 40) go(dx < 0 ? index + 1 : index - 1); // swipe left = next
    touchStartX.current = null;
    setPaused(false);
  }

  function onKeyDown(e) {
    if (e.key === "ArrowLeft") go(index - 1);
    if (e.key === "ArrowRight") go(index + 1);
  }

  return (
    <section className={hero ? "hero-gallery reveal" : "container gallery-section"} style={hero ? { "--i": 2 } : undefined}>
      {hero ? (
        <div className="hero-gallery-head">
          <span className="pulse-dot red" />
          <b>Our activities</b>
          <small>{index + 1} / {count}</small>
        </div>
      ) : (
        <>
          <p className="eyebrow center reveal">Recent work</p>
          <h2 className="section-title reveal">What we’ve been doing</h2>
        </>
      )}

      <div
        className={`gallery${hero ? "" : " reveal"}${paused ? " gallery-paused" : ""}`}
        role="region"
        aria-roledescription="carousel"
        aria-label="Photos of our recent work"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="gallery-track" style={{ transform: `translateX(-${index * 100}%)` }}>
          {GALLERY.map((slide, i) => (
            <figure className="gallery-slide" key={slide.src} aria-hidden={i !== index}>
              <img src={slide.src} alt={slide.title} loading={i === 0 ? "eager" : "lazy"} draggable={false} />
              <figcaption>
                <strong>{slide.title}</strong>
                <span>{slide.caption}</span>
              </figcaption>
            </figure>
          ))}
        </div>

        {count > 1 && (
          <>
            <button type="button" className="gallery-arrow gallery-prev" aria-label="Previous photo" onClick={() => go(index - 1)}>
              ‹
            </button>
            <button type="button" className="gallery-arrow gallery-next" aria-label="Next photo" onClick={() => go(index + 1)}>
              ›
            </button>

            <div className="gallery-dots">
              {GALLERY.map((slide, i) => (
                <button
                  key={slide.src}
                  type="button"
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === index}
                  className={i === index ? "on" : ""}
                  onClick={() => go(i)}
                />
              ))}
            </div>

            {/* Thin bar that fills while the current photo is showing */}
            <span key={index} className="gallery-progress" style={{ animationDuration: `${INTERVAL}ms` }} />
          </>
        )}
      </div>
    </section>
  );
}