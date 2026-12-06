import { Link } from "react-router-dom";
import Icon from "./Icons.jsx";
import { isPast, splitDate, timeRange, typeInfo } from "../data/events.js";

export function EventArt({ type }) {
  return (
    <div className="event-cover-art">
      <Icon name={typeInfo(type).icon} size={64} strokeWidth={1.5} />
    </div>
  );
}

export default function EventCard({ event: e, index = 0 }) {
  const info = typeInfo(e.type);
  const d = splitDate(e.event_date);
  const past = isPast(e);
  const status = e.status === "upcoming" && past ? "completed" : e.status;
  const full = e.capacity && e.registered_count >= e.capacity;

  return (
    <Link to={`/events/${e.id}`} className={`card card-hover event-card reveal t-${e.type}`} style={{ "--i": index % 6 }}>
      <div className="event-cover">
        {e.image_url ? <img src={e.image_url} alt="" loading="lazy" /> : <EventArt type={e.type} />}
        <div className="event-date">
          <b>{d.day}</b>
          <small>{d.month}</small>
        </div>
        {status !== "upcoming" && <span className={`badge badge-${status}`}>{status === "completed" ? "Ended" : "Cancelled"}</span>}
        {status === "upcoming" && e.is_registered && <span className="badge badge-accepted">You're going</span>}
        {status === "upcoming" && !e.is_registered && full && <span className="badge badge-pending">Full</span>}
      </div>

      <div className="event-body">
        <span className="event-type">
          <Icon name={info.icon} size={14} strokeWidth={2.2} /> {info.label}
        </span>
        <h3>{e.title}</h3>
        <div className="event-meta">
          <span><Icon name="clock" size={15} /> {timeRange(e)}</span>
          <span><Icon name="pin" size={15} /> {e.venue}, {e.city}</span>
          {e.capacity ? (
            <span><Icon name="users" size={15} /> {e.registered_count}/{e.capacity} registered</span>
          ) : (
            <span><Icon name="users" size={15} /> {e.registered_count} registered · open to all</span>
          )}
        </div>
      </div>
    </Link>
  );
}
