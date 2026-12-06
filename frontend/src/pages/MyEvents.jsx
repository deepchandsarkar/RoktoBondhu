import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import EventCard from "../components/EventCard.jsx";
import Icon from "../components/Icons.jsx";

export default function MyEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/events/mine")
      .then((d) => setEvents(d.events))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHeader eyebrow="Your account" title="My Events" text="Events you've registered for." />

      <div className="container page">
        {error && <p className="alert alert-error">{error}</p>}
        {loading && <div className="loading-block"><span className="spinner spinner-lg" /></div>}

        {!loading && !error && events.length === 0 && (
          <div className="empty page-narrow" style={{ margin: "0 auto" }}>
            <div className="empty-icon"><Icon name="calendar" size={26} /></div>
            <h3>No events yet</h3>
            <p>Browse free check-ups and camps and save your spot.</p>
            <Link to="/events" className="btn btn-primary">Browse events</Link>
          </div>
        )}

        <div className="event-grid">
          {events.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
        </div>
      </div>
    </>
  );
}
