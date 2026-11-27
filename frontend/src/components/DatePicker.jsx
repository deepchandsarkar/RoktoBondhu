import { useEffect, useMemo, useRef, useState } from "react";

/* Minimal date picker: quick shortcuts + a month calendar.
   It works with plain "YYYY-MM-DD" text and LOCAL date parts, so there is
   never a timezone shift (no new Date("2025-01-15") anywhere).

   Props
     mode   "future" (default): blocks past days. Use for "Required Date".
            "past": blocks future days. Use for "Last Donation Date".
     name, value, onChange   works like a normal input
     required                keeps the browser's "please fill this" check */

const pad = (n) => String(n).padStart(2, "0");
const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function fromStr(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function todayStart() {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => Boolean(a && b && a.getTime() === b.getTime());

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export default function DatePicker({
  id,
  name,
  value,
  onChange,
  required = false,
  mode = "future",
  placeholder = "Select date",
}) {
  const rootRef = useRef(null);
  const today = todayStart();
  const selected = fromStr(value);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const base = selected || today;
    return { y: base.getFullYear(), m: base.getMonth() };
  });

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;

    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);

    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pick(date) {
    onChange({ target: { name, value: date ? toStr(date) : "" } });
    setOpen(false);
  }

  function toggle() {
    if (!open) {
      const base = selected || today;
      setView({ y: base.getFullYear(), m: base.getMonth() });
    }
    setOpen((o) => !o);
  }

  function shiftMonth(delta) {
    setView(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const count = new Date(view.y, view.m + 1, 0).getDate();
    const list = Array(first.getDay()).fill(null);
    for (let day = 1; day <= count; day++) list.push(new Date(view.y, view.m, day));
    return list;
  }, [view]);

  const viewIndex = view.y * 12 + view.m;
  const todayIndex = today.getFullYear() * 12 + today.getMonth();
  const prevDisabled = mode === "future" && viewIndex <= todayIndex;
  const nextDisabled = mode === "past" && viewIndex >= todayIndex;
  const isBlocked = (d) => (mode === "future" ? d < today : d > today);

  const quick =
    mode === "future"
      ? [
          { label: "Today", date: today },
          { label: "Tomorrow", date: addDays(today, 1) },
          { label: "In 3 days", date: addDays(today, 3) },
        ]
      : [
          { label: "Today", date: today },
          { label: "Yesterday", date: addDays(today, -1) },
          { label: "A week ago", date: addDays(today, -7) },
        ];

  const label = selected
    ? selected.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : placeholder;

  return (
    <div className="dp-root" ref={rootRef}>
      <button
        type="button"
        id={id}
        className={`dp-trigger${open ? " dp-open" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
      >
        <span className={selected ? "" : "dp-placeholder"}>{label}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>

      {/* Invisible field so the browser's "required" check still works */}
      <input
        className="dp-proxy"
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value || ""}
        onChange={() => {}}
      />

      {open && (
        <div className="dp-popover" role="dialog" aria-label="Choose a date">
          <div className="dp-chips">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                className={`dp-chip${sameDay(selected, q.date) ? " dp-chip-on" : ""}`}
                onClick={() => pick(q.date)}
              >
                {q.label}
              </button>
            ))}
          </div>

          <div className="dp-head">
            <button type="button" className="dp-nav" aria-label="Previous month" disabled={prevDisabled} onClick={() => shiftMonth(-1)}>
              ‹
            </button>
            <strong>
              {MONTHS[view.m]} {view.y}
            </strong>
            <button type="button" className="dp-nav" aria-label="Next month" disabled={nextDisabled} onClick={() => shiftMonth(1)}>
              ›
            </button>
          </div>

          <div className="dp-weekdays">
            {WEEKDAYS.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>

          <div className="dp-grid">
            {cells.map((d, i) =>
              d ? (
                <button
                  key={i}
                  type="button"
                  className={"dp-day" + (sameDay(d, selected) ? " dp-selected" : "") + (sameDay(d, today) ? " dp-today" : "")}
                  disabled={isBlocked(d)}
                  onClick={() => pick(d)}
                >
                  {d.getDate()}
                </button>
              ) : (
                <span key={i} />
              )
            )}
          </div>

          {!required && value && (
            <button type="button" className="dp-clear" onClick={() => pick(null)}>
              Clear date
            </button>
          )}
        </div>
      )}
    </div>
  );
}
