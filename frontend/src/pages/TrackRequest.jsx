import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/Icons.jsx";
import PageHeader from "../components/PageHeader.jsx";

const POLL_MS = 15000;

// Status of one emergency request. Works without logging in: the code in the link is the key.
export default function TrackRequest() {
  const { code } = useParams();
  const toast = useToast();

  const [r, setR] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Keep checking while the request is still waiting
  useEffect(() => {
    let timer;
    let alive = true;
    async function load() {
      try {
        const d = await api(`/api/blood-requests/track/${code}`, { auth: false });
        if (!alive) return;
        setR(d.request);
        if (d.request.status === "open" || d.request.status === "pending") timer = setTimeout(load, POLL_MS);
      } catch (err) {
        if (alive) setError(err.message);
      }
    }
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code]);

  async function close() {
    setBusy(true);
    try {
      const d = await api(`/api/blood-requests/track/${code}/cancel`, { method: "PATCH", auth: false });
      setR((x) => ({ ...x, status: "cancelled" }));
      toast(d.message);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href).then(() => toast("Link copied. Keep it to check later."));
  }

  return (
    <>
      <PageHeader eyebrow="Emergency" title="Request Status" text="This page updates by itself. Keep your phone close." />

      <div className="container page page-narrow">
        {error && (
          <>
            <p className="alert alert-error">{error}</p>
            <Link to="/emergency" className="btn btn-primary">New emergency request</Link>
          </>
        )}
        {!r && !error && <div className="loading-block"><span className="spinner spinner-lg" />Loading…</div>}

        {r && (
          <div className="card track-card">
            <div className="track-status">
              {r.status === "open" && (
                <>
                  <span className="radar"><span className="blood-badge blood-badge-lg">{r.blood_group}</span></span>
                  <h2>Waiting for a donor</h2>
                  <p className="muted">
                    All {r.matching_donors} available {r.blood_group} donor(s) can see your request and your phone number.
                    The first one who accepts shows up here.
                  </p>
                </>
              )}

              {r.status === "pending" && (
                <>
                  <span className="radar"><span className="blood-badge blood-badge-lg">{r.blood_group}</span></span>
                  <h2>Sent to {r.donor_name}</h2>
                  <p className="muted">They've been alerted and can see your number. You can also call them now.</p>
                  <a href={`tel:${r.donor_phone}`} className="btn btn-outline btn-lg">
                    <Icon name="phone" size={18} /> Call {r.donor_phone}
                  </a>
                </>
              )}

              {r.status === "accepted" && (
                <>
                  <span className="track-ok"><Icon name="check" size={34} strokeWidth={2.4} /></span>
                  <h2>{r.donor_name} is coming</h2>
                  <p className="muted">They accepted your request. Call them to confirm the time.</p>
                  <a href={`tel:${r.donor_phone}`} className="btn btn-primary btn-lg">
                    <Icon name="phone" size={18} /> Call {r.donor_name} · {r.donor_phone}
                  </a>
                </>
              )}

              {r.status === "declined" && (
                <>
                  <h2>{r.donor_name} can't donate this time</h2>
                  <p className="muted">Go back and send the request to another donor.</p>
                  <Link to="/emergency" className="btn btn-primary btn-lg">Choose another donor</Link>
                </>
              )}

              {r.status === "cancelled" && (
                <>
                  <h2>Request closed</h2>
                  <p className="muted">Donors no longer see this request.</p>
                </>
              )}
            </div>

            <dl className="details">
              <div><dt>Hospital</dt><dd>{r.hospital_name}</dd></div>
              <div><dt>Location</dt><dd>{r.city}, {r.district}</dd></div>
              <div><dt>Bags</dt><dd>{r.units_needed}</dd></div>
              <div><dt>Patient</dt><dd>{r.patient_name}</dd></div>
            </dl>

            <div className="form-actions" style={{ marginTop: 20 }}>
              <Link to="/emergency" className="btn btn-outline btn-sm">← Back to donors</Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={copyLink}>Copy link</button>
              {(r.status === "open" || r.status === "pending") && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={close} disabled={busy}>
                  We found blood, close request
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
