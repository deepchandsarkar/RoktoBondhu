// Event types: label + icon. Colors live in index.css (.t-<type>).
export const EVENT_TYPES = {
  medical_checkup: { label: "Free Medical Check-up", short: "Medical check-up", icon: "stethoscope" },
  blood_grouping: { label: "Free Blood Group Test", short: "Blood grouping", icon: "flask" },
  donation_camp: { label: "Blood Donation Camp", short: "Donation camp", icon: "heart" },
  awareness: { label: "Awareness Program", short: "Awareness", icon: "megaphone" },
  other: { label: "Community Event", short: "Other", icon: "star" },
};

export const typeInfo = (type) => EVENT_TYPES[type] || EVENT_TYPES.other;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12-20" -> { day: "20", month: "Dec", long: "Sun, 20 Dec 2026" }  (no timezone shift)
export function splitDate(s) {
  const [y, m, d] = (s || "").split("-").map(Number);
  if (!y) return { day: "–", month: "", long: "" };
  const date = new Date(y, m - 1, d);
  return {
    day: String(d),
    month: MONTHS[m - 1],
    long: date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  };
}

// "14:30" -> "2:30 PM"
export function prettyTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function timeRange(e) {
  if (!e.start_time) return "Time to be announced";
  return e.end_time ? `${prettyTime(e.start_time)} – ${prettyTime(e.end_time)}` : `From ${prettyTime(e.start_time)}`;
}

export function isPast(e) {
  const t = new Date();
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  return e.event_date < today;
}
