import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";

const STATUS_LABEL = {
  open: "Open",
  pending: "Waiting for donor",
  accepted: "Accepted",
  declined: "Declined",
  cancelled: "Cancelled",
};

export default function MyRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api("/api/blood-requests/mine")
      .then((data) => setRequests(data.requests))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function cancelRequest(id) {
    setError("");
    setMessage("");
    try {
      const data = await api(`/api/blood-requests/${id}/cancel`, { method: "PATCH" });
      setRequests((previous) => previous.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r)));
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Your account" title="My Blood Requests" text="Track and manage your blood requests." />

      <div className="container page page-narrow">
        {error && <p className="alert alert-error">{error}</p>}
        {message && <p className="alert alert-success">{message}</p>}
        {loading && <p className="muted center">Loading your requests...</p>}

        {!loading && !error && requests.length === 0 && (
          <div className="empty">
            <div className="empty-icon">🩸</div>
            <h3>No Requests Yet</h3>
            <p>You haven't created any blood requests yet.</p>
            <Link to="/create-request" className="btn btn-primary">Create a request</Link>
          </div>
        )}

        {requests.map((r, i) => (
          <div className="card req-card reveal" style={{ "--i": i % 6 }} key={r.id}>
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
                <p>{r.donor_name ? `Sent to ${r.donor_name}` : "Open to all matching donors"}</p>
                {r.additional_message && <p className="muted">"{r.additional_message}"</p>}
              </div>

              <span className={`badge badge-${r.status}`}>{STATUS_LABEL[r.status]}</span>
            </div>

            {r.status === "accepted" && r.donor_phone && (
              <p className="alert alert-success">
                {r.donor_name} accepted. Call <strong>{r.donor_phone}</strong>
              </p>
            )}

            {(r.status === "open" || r.status === "pending") && (
              <div className="form-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => cancelRequest(r.id)}>
                  Cancel request
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
