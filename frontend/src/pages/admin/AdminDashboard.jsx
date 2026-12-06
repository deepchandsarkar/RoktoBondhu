import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";
import Icon from "../../components/Icons.jsx";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/stats").then((d) => setStats(d.stats)).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="alert alert-error">{error}</p>;
  if (!stats) {
    return (
      <div className="stat-grid">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}
      </div>
    );
  }

  const cards = [
    { tone: "tone-red", icon: "users", value: stats.users.total, label: "Users", sub: `${stats.users.donors} donors · ${stats.users.seekers} seekers` },
    { tone: "tone-green", icon: "heart", value: stats.donors.available, label: "Donors available", sub: `${stats.users.blocked} blocked accounts` },
    { tone: "tone-blue", icon: "drop", value: stats.requests.active, label: "Active requests", sub: `${stats.requests.accepted} accepted of ${stats.requests.total}` },
    { tone: "tone-violet", icon: "calendar", value: stats.events.upcoming, label: "Upcoming events", sub: `${stats.events.registrations} total registrations` },
  ];
  const maxGroup = Math.max(1, ...stats.blood_groups.map((g) => g.count));
  const ALL = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
  const groups = ALL.map((bg) => ({ bg, count: stats.blood_groups.find((g) => g.blood_group === bg)?.count || 0 }));

  return (
    <>
      <div className="stat-grid">
        {cards.map((c, i) => (
          <div key={c.label} className={`card stat-card card-hover reveal ${c.tone}`} style={{ "--i": i }}>
            <div className="stat-icon"><Icon name={c.icon} /></div>
            <strong>{c.value}</strong>
            <span>{c.label}</span>
            <small>{c.sub}</small>
          </div>
        ))}
      </div>

      <div className="admin-grid-2">
        <div className="card reveal">
          <h3 className="card-title">Donors by blood group</h3>
          <div className="bar-chart">
            {groups.map((g, i) => (
              <div className="bar-row" key={g.bg}>
                <b>{g.bg}</b>
                <div className="bar-track">
                  <span style={{ width: `${(g.count / maxGroup) * 100}%`, animationDelay: `${i * 60}ms` }} />
                </div>
                <em>{g.count}</em>
              </div>
            ))}
          </div>
        </div>

        <div className="card reveal" style={{ "--i": 1 }}>
          <h3 className="card-title">
            Newest users <Link to="/admin/users" className="btn btn-ghost btn-xs">See all</Link>
          </h3>
          <div className="mini-list">
            {stats.recent_users.length === 0 && <p className="muted">No users yet.</p>}
            {stats.recent_users.map((u) => (
              <div key={u.id}>
                <span className="avatar avatar-sm">{u.full_name.charAt(0).toUpperCase()}</span>
                <div className="grow"><b>{u.full_name}</b><small>{u.email}</small></div>
                <span className={`badge badge-${u.role}`}>{u.role}</span>
              </div>
            ))}
          </div>
          <div className="form-actions" style={{ marginTop: 18 }}>
            <Link to="/admin/events?new=1" className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Launch an event</Link>
          </div>
        </div>
      </div>
    </>
  );
}
