import { useEffect, useState } from "react";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import Icon from "../components/Icons.jsx";

const STATUS_LABEL = {
  pending: "Waiting for you",
  accepted: "Accepted",
  declined: "Declined",
  cancelled: "Cancelled",
  open: "Open",
};

function timeAgo(ts) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export default function DonorRequests() {
  const [tab, setTab] = useState(null); // null until first load picks one
  const [incoming, setIncoming] = useState([]);
  const [open, setOpen] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const [a, b] = await Promise.all([api("/api/blood-requests/incoming"), api("/api/blood-requests/open")]);
      setIncoming(a.requests);
      setOpen(b.requests);
      // Open the tab that has an emergency waiting
      const urgentForMe = a.requests.some((r) => r.is_emergency && r.status === "pending");
      setTab((t) => t || (urgentForMe ? "incoming" : b.requests.some((r) => r.is_emergency) ? "open" : "incoming"));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // stay fresh while the page is open
    return () => clearInterval(t);
  }, []);

  async function respond(id, action) {
    setError("");
    setMessage("");
    try {
      const data = await api(`/api/blood-requests/${id}/respond`, { method: "PATCH", body: { action } });
      setMessage(data.message);
      await load();
      if (action === "accept") setTab("incoming");
    } catch (err) {
      setError(err.message);
    }
  }

  const current = tab || "incoming";
  const list = current === "incoming" ? incoming : open;
  const urgentOpen = open.filter((r) => r.is_emergency).length;
  const urgentMine = incoming.filter((r) => r.is_emergency && r.status === "pending").length;

  return (
    <>
      <PageHeader eyebrow="For donors" title="Requests For Me" text="People who need your blood group." />

      <div className="container page page-narrow">
        {error && <p className="alert alert-error">{error}</p>}
        {message && <p className="alert alert-success">{message}</p>}

        <div className="segmented" role="tablist">
          <button type="button" className={current === "incoming" ? "active" : ""} onClick={() => setTab("incoming")}>
            Sent to me ({incoming.length}){urgentMine > 0 && <span className="tab-alert">{urgentMine} urgent</span>}
          </button>
          <button type="button" className={current === "open" ? "active" : ""} onClick={() => setTab("open")}>
            Open requests ({open.length}){urgentOpen > 0 && <span className="tab-alert">{urgentOpen} urgent</span>}
          </button>
        </div>

        {loading && <div className="loading-block"><span className="spinner spinner-lg" /></div>}

        {!loading && list.length === 0 && (
          <div className="empty">
            <div className="empty-icon">🩸</div>
            <h3>Nothing here yet</h3>
            <p>
              {current === "incoming"
                ? "No one has sent you a request."
                : "There are no open requests for your blood group right now."}
            </p>
          </div>
        )}

        {list.map((r, i) => (
          <div className={`card req-card reveal${r.is_emergency && (r.status === "open" || r.status === "pending") ? " req-emergency" : ""}`} style={{ "--i": i % 6 }} key={r.id}>
            {r.is_emergency ? (
              <div className="emergency-strip">
                <Icon name="bolt" size={14} strokeWidth={2.4} /> Emergency · {timeAgo(r.created_at)}
              </div>
            ) : null}

            <div className="req-top">
              <span className="blood-badge blood-badge-lg">{r.blood_group}</span>

              <div className="req-info">
                <h3>{r.patient_name}</h3>
                <p>{r.hospital_name}, {r.city}, {r.district}</p>
                <p>
                  {r.units_needed} {Number(r.units_needed) === 1 ? "bag" : "bags"}
                  {r.is_emergency ? " needed now" : ` needed by ${r.required_date}`}
                </p>
                <p className="muted">Requested by {r.seeker_name}</p>
                {r.additional_message && <p className="muted">"{r.additional_message}"</p>}
              </div>

              <span className={`badge badge-${r.status}`}>{STATUS_LABEL[r.status]}</span>
            </div>

            {r.status === "accepted" && r.contact_number && (
              <p className="alert alert-success">
                Thank you! Contact {r.seeker_name}: <a href={`tel:${r.contact_number}`}><strong>{r.contact_number}</strong></a>
              </p>
            )}

            {(r.status === "pending" || r.status === "open") && (
              <div className="form-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => respond(r.id, "accept")}>
                  {r.is_emergency ? "I can donate" : "Accept"}
                </button>
                {r.is_emergency && r.contact_number ? (
                  <a href={`tel:${r.contact_number}`} className="btn btn-outline btn-sm">
                    <Icon name="phone" size={15} /> Call {r.contact_number}
                  </a>
                ) : null}
                {r.status === "pending" && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => respond(r.id, "decline")}>
                    Decline
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
