import { useEffect, useState } from "react";
import { api } from "../api.js";

const STATUS_LABEL = {
  pending: "Waiting for you",
  accepted: "Accepted",
  declined: "Declined",
  cancelled: "Cancelled",
  open: "Open",
};

export default function DonorRequests() {
  const [tab, setTab] = useState("incoming");
  const [incoming, setIncoming] = useState([]);
  const [open, setOpen] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const [a, b] = await Promise.all([
        api("/api/blood-requests/incoming"),
        api("/api/blood-requests/open"),
      ]);
      setIncoming(a.requests);
      setOpen(b.requests);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function respond(id, action) {
    setError("");
    setMessage("");
    try {
      const data = await api(`/api/blood-requests/${id}/respond`, { method: "PATCH", body: { action } });
      setMessage(data.message);
      await load(); // refresh both lists
      if (action === "accept") setTab("incoming");
    } catch (err) {
      setError(err.message);
    }
  }

  const list = tab === "incoming" ? incoming : open;

  return (
    <div className="container page page-narrow">
      <div className="page-heading">
        <h1>Requests For Me</h1>
        <p>People who need your blood group.</p>
      </div>

      {error && <p className="alert alert-error">{error}</p>}
      {message && <p className="alert alert-success">{message}</p>}

      <div className="segmented" role="tablist">
        <button type="button" className={tab === "incoming" ? "active" : ""} onClick={() => setTab("incoming")}>
          Sent to me ({incoming.length})
        </button>
        <button type="button" className={tab === "open" ? "active" : ""} onClick={() => setTab("open")}>
          Open requests ({open.length})
        </button>
      </div>

      {loading && <p className="muted center">Loading...</p>}

      {!loading && list.length === 0 && (
        <div className="empty">
          <h3>Nothing here yet</h3>
          <p>
            {tab === "incoming"
              ? "No one has sent you a request."
              : "There are no open requests for your blood group right now."}
          </p>
        </div>
      )}

      {list.map((r) => (
        <div className="card req-card" key={r.id}>
          <div className="req-top">
            <span className="blood-badge blood-badge-lg">{r.blood_group}</span>

            <div className="req-info">
              <h3>{r.patient_name}</h3>
              <p>
                {r.hospital_name}, {r.city}, {r.district}
              </p>
              <p>
                {r.units_needed} {Number(r.units_needed) === 1 ? "bag" : "bags"} needed by {r.required_date}
              </p>
              <p className="muted">Requested by {r.seeker_name}</p>
              {r.additional_message && <p className="muted">"{r.additional_message}"</p>}
            </div>

            <span className={`badge badge-${r.status}`}>{STATUS_LABEL[r.status]}</span>
          </div>

          {r.status === "accepted" && r.contact_number && (
            <p className="alert alert-success">
              Thank you! Contact {r.seeker_name}: <strong>{r.contact_number}</strong>
            </p>
          )}

          {(r.status === "pending" || r.status === "open") && (
            <div className="form-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => respond(r.id, "accept")}>
                Accept
              </button>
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
  );
}
