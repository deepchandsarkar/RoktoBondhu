import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import EventCard from "../components/EventCard.jsx";
import Icon from "../components/Icons.jsx";
import { EVENT_TYPES } from "../data/events.js";

export default function Events() {
  // Filters live in the URL (?type=...&when=...) so links and the back button keep them
  const [params, setParams] = useSearchParams();
  const type = params.get("type") || "";
  const when = params.get("when") || "upcoming";

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    const q = new URLSearchParams({ when });
    if (type) q.set("type", type);
    api(`/api/events?${q}`)
      .then((d) => setEvents(d.events))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [type, when]);

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        eyebrow="Community events"
        title="Free Health Events"
        text="Free medical check-ups, blood group tests and donation camps run by RoktoBondhu. Register to save your spot."
      />

      <section className="container page">
        <div className="events-toolbar">
          <div className="chips">
            <button type="button" className={`chip${!type ? " active" : ""}`} onClick={() => setFilter("type", "")}>All</button>
            {Object.entries(EVENT_TYPES).map(([key, t]) => (
              <button key={key} type="button" className={`chip${type === key ? " active" : ""}`} onClick={() => setFilter("type", key)}>
                <Icon name={t.icon} size={15} /> {t.short}
              </button>
            ))}
          </div>
          <div className="segmented">
            <button type="button" className={when === "upcoming" ? "active" : ""} onClick={() => setFilter("when", "")}>Upcoming</button>
            <button type="button" className={when === "past" ? "active" : ""} onClick={() => setFilter("when", "past")}>Past</button>
          </div>
        </div>

        {error && <p className="alert alert-error">{error}</p>}

        {loading ? (
          <div className="event-grid">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 340 }} />)}
          </div>
        ) : events.length === 0 ? (
          !error && (
            <div className="empty">
              <div className="empty-icon"><Icon name="calendar" size={26} /></div>
              <h3>No {when === "past" ? "past" : "upcoming"} events</h3>
              <p>{when === "past" ? "Nothing here yet." : "New events are posted regularly. Check back soon."}</p>
            </div>
          )
        ) : (
          <div className="event-grid">
            {events.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
          </div>
        )}
      </section>
    </>
  );
}
