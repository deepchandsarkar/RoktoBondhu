import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { useToast } from "../../context/ToastContext.jsx";
import Icon from "../../components/Icons.jsx";
import { ConfirmDialog } from "../../components/Modal.jsx";

const STATUSES = ["", "open", "pending", "accepted", "declined", "cancelled"];

export default function AdminRequests() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    api(`/api/admin/requests${status ? `?status=${status}` : ""}`)
      .then((d) => { setRequests(d.requests); setError(""); })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [status]);

  async function remove() {
    setBusy(true);
    try {
      const d = await api(`/api/admin/requests/${confirm.id}`, { method: "DELETE" });
      setRequests((list) => list.filter((r) => r.id !== confirm.id));
      toast(d.message);
      setConfirm(null);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <div className="chips">
          {STATUSES.map((s) => (
            <button key={s || "all"} className={`chip${status === s ? " active" : ""}`} onClick={() => setStatus(s)}>
              {s ? s[0].toUpperCase() + s.slice(1) : "All"}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Patient</th><th>Hospital</th><th>Needed by</th><th>Seeker</th><th>Donor</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {!loading && requests.length === 0 && (
              <tr><td colSpan="7" className="center muted" style={{ padding: 40 }}>No requests.</td></tr>
            )}
            {loading && (
              <tr><td colSpan="7" className="center" style={{ padding: 40 }}><span className="spinner spinner-lg" /></td></tr>
            )}
            {!loading && requests.map((r, i) => (
              <tr key={r.id} className="table-row-in" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <td>
                  <div className="cell-user">
                    <span className="blood-badge">{r.blood_group}</span>
                    <div><b>{r.patient_name}</b><small>{r.units_needed} bag(s) · {r.contact_number}</small></div>
                  </div>
                </td>
                <td>{r.hospital_name}<br /><small className="muted">{r.city}, {r.district}</small></td>
                <td>{r.required_date}</td>
                <td>{r.seeker_name}<br /><small className="muted">{r.seeker_email}</small></td>
                <td>{r.donor_name || <span className="muted">Open</span>}</td>
                <td><span className={`badge badge-${r.status}`}>{r.status}</span></td>
                <td>
                  <div className="actions">
                    <button className="btn btn-danger btn-xs" onClick={() => setConfirm(r)} aria-label="Delete request">
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {confirm && (
        <ConfirmDialog
          title="Delete this request?"
          text={`The request for ${confirm.patient_name} at ${confirm.hospital_name} will be removed for everyone.`}
          busy={busy}
          onConfirm={remove}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
