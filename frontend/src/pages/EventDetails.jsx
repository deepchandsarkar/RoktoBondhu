import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/Icons.jsx";
import { EventArt } from "../components/EventCard.jsx";
import { isPast, splitDate, timeRange, typeInfo } from "../data/events.js";

export default function EventDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/api/events/${id}`)
      .then((d) => setEvent(d.event))
      .catch((err) => setError(err.message));
  }, [id]);

  async function toggleRegistration() {
    if (!user) return navigate("/login", { state: { from: `/events/${id}` } });
    setBusy(true);
    try {
      const going = event.is_registered;
      const d = await api(`/api/events/${id}/register`, { method: going ? "DELETE" : "POST" });
      setEvent((e) => ({ ...e, is_registered: !going, registered_count: e.registered_count + (going ? -1 : 1) }));
      toast(d.message);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="container page page-narrow">
        <Link to="/events" className="back-link">← All events</Link>
        <p className="alert alert-error">{error}</p>
      </div>
    );
  }

  if (!event) return <div className="loading-block"><span className="spinner spinner-lg" />Loading event…</div>;

  const info = typeInfo(event.type);
  const d = splitDate(event.event_date);
  const past = isPast(event);
  const closed = event.status !== "upcoming" || past;
  const full = event.capacity && event.registered_count >= event.capacity;
  const pct = event.capacity ? Math.min(100, Math.round((event.registered_count / event.capacity) * 100)) : 0;

  return (
    <div className={`container page t-${event.type}`}>
      <Link to="/events" className="back-link">← All events</Link>

      <div className="event-hero reveal">
        {event.image_url ? <img src={event.image_url} alt="" /> : <EventArt type={event.type} />}
      </div>

      <div className="event-layout">
        <div className="reveal" style={{ "--i": 1 }}>
          <span className="event-type"><Icon name={info.icon} size={15} strokeWidth={2.2} /> {info.label}</span>
          <h1>{event.title}</h1>
          {event.status === "cancelled" && <p className="alert alert-error">This event has been cancelled.</p>}
          {event.status !== "cancelled" && past && <p className="alert alert-info">This event has ended.</p>}
          <p className="event-description">{event.description}</p>
        </div>

        <aside className="card event-side reveal" style={{ "--i": 2 }}>
          <div className="event-meta">
            <span><Icon name="calendar" size={18} /><span><b>{d.long}</b>{timeRange(event)}</span></span>
            <span><Icon name="pin" size={18} /><span><b>{event.venue}</b>{event.city}, {event.district}</span></span>
            {event.contact && <span><Icon name="phone" size={18} /><span><b>Contact</b>{event.contact}</span></span>}
            <span>
              <Icon name="users" size={18} />
              <span>
                <b>{event.registered_count} registered</b>
                {event.capacity ? `${Math.max(event.capacity - event.registered_count, 0)} of ${event.capacity} spots left` : "No limit"}
              </span>
            </span>
          </div>
          {event.capacity ? <div className="seat-bar"><span style={{ width: `${pct}%` }} /></div> : null}

          <div style={{ marginTop: 20 }}>
            {user?.role === "admin" ? (
              <Link to="/admin/events" className="btn btn-outline btn-block">Manage in admin panel</Link>
            ) : closed ? (
              <button className="btn btn-outline btn-block" disabled>Registration closed</button>
            ) : event.is_registered ? (
              <>
                <p className="alert alert-success">You're registered for this event.</p>
                <button className="btn btn-ghost btn-block" onClick={toggleRegistration} disabled={busy}>
                  {busy ? <span className="spinner" /> : "Cancel my registration"}
                </button>
              </>
            ) : full ? (
              <button className="btn btn-outline btn-block" disabled>Event is full</button>
            ) : (
              <button className="btn btn-primary btn-block" onClick={toggleRegistration} disabled={busy}>
                {busy ? <span className="spinner" /> : user ? "Register — it's free" : "Log in to register"}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
