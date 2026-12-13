import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/Icons.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { BLOOD_GROUPS, CAN_RECEIVE_FROM } from "../data/blood.js";
import { DISTRICTS } from "../data/districts.js";

const POLL_MS = 15000;

// Remember the seeker's details and sent requests on this device (no account needed)
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: works for this visit only
  }
};

const STATUS = {
  pending: { label: "Waiting for reply", cls: "pending" },
  open: { label: "Sent to all", cls: "open" },
  accepted: { label: "Accepted", cls: "accepted" },
  declined: { label: "Declined", cls: "declined" },
  cancelled: { label: "Closed", cls: "cancelled" },
};

export default function Emergency() {
  const { user } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState(() => ({
    requester_name: user?.full_name || "",
    contact_number: "",
    blood_group: "",
    units_needed: 1,
    patient_name: "",
    hospital_name: "",
    district: "",
    city: "",
    additional_message: "",
    ...load("emergencyForm", {}),
  }));
  const [step, setStep] = useState("details"); // "details" -> "donors"
  const [donors, setDonors] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(null); // donor id (or "all") being sent to
  const [locating, setLocating] = useState(false);
  const [areaFilter, setAreaFilter] = useState("all"); // all | area | district

  // Requests sent from this device: { [donorId or "all"]: { code, status, donor_name } }
  const [sent, setSent] = useState(() => load("emergencySent", {}));
  const sentRef = useRef(sent);
  sentRef.current = sent;

  useEffect(() => save("emergencySent", sent), [sent]);

  // Remember everything typed here, so name/phone/hospital are never asked twice
  useEffect(() => {
    const { additional_message, patient_name, ...keep } = form;
    save("emergencyForm", keep);
  }, [form]);

  // Logged in? Fill name + phone from the account automatically
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, requester_name: user.full_name || f.requester_name }));
    api("/api/auth/me")
      .then((d) => {
        if (d.user?.phone) setForm((f) => ({ ...f, contact_number: d.user.phone }));
      })
      .catch(() => {});
  }, [user]);

  // Keep the status of sent requests up to date (accepted / declined)
  useEffect(() => {
    let alive = true;
    let timer;
    async function poll() {
      const entries = Object.entries(sentRef.current).filter(([, v]) => v.status === "pending" || v.status === "open");
      for (const [key, v] of entries) {
        try {
          const d = await api(`/api/blood-requests/track/${v.code}`, { auth: false });
          if (!alive) return;
          if (d.request.status !== v.status) {
            setSent((s) => ({ ...s, [key]: { ...s[key], status: d.request.status, donor_name: d.request.donor_name } }));
            if (d.request.status === "accepted") toast(`${d.request.donor_name} accepted your request. Call them now.`);
          }
        } catch {
          // ignore one failed check
        }
      }
      if (alive) timer = setTimeout(poll, POLL_MS);
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [toast]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function findDonors(e) {
    e?.preventDefault();
    setError("");
    if (!form.blood_group) return setError("Pick the blood group needed.");
    setLoading(true);
    try {
      const { additional_message, patient_name, ...keep } = form;
      save("emergencyForm", keep); // remember name, phone, hospital for next time
      const d = await api("/api/blood-requests/emergency/donors", { method: "POST", body: form });
      setDonors(d.donors);
      setStep("donors");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function sendTo(donor) {
    const key = donor ? String(donor.user_id) : "all";
    setBusy(key);
    try {
      const d = await api("/api/blood-requests/emergency", {
        method: "POST",
        body: { ...form, units_needed: Number(form.units_needed), donor_id: donor?.user_id },
      });
      setSent((s) => ({
        ...s,
        [key]: { code: d.tracking_code, status: donor ? "pending" : "open", donor_name: donor?.full_name },
      }));
      toast(d.message);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(null);
    }
  }

  // Fill district + area from the device GPS (OpenStreetMap reverse geocoding)
  function useMyLocation() {
    if (!navigator.geolocation) return setError("Location is not supported on this device. Type your district and area instead.");
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=14&addressdetails=1&accept-language=en`
          );
          const d = await r.json();
          const a = d.address || {};
          const district = (a.state_district || a.county || "").replace(/\s+(District|Upazila)$/i, "");
          const area = a.suburb || a.neighbourhood || a.city || a.town || a.village || a.county?.replace(/\s+Upazila$/i, "") || "";
          if (!district && !area) throw new Error("not found");
          setForm((f) => ({ ...f, district: district || f.district, city: area || f.city }));
          toast(`Location found: ${area ? area + ", " : ""}${district}`);
        } catch {
          setError("Could not find your location automatically. Type your district and area instead.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError("Location permission was denied. Type your district and area instead.");
      },
      { timeout: 10000 }
    );
  }

  const visibleDonors = donors.filter((d) =>
    areaFilter === "area" ? d.same_city : areaFilter === "district" ? d.same_district : true
  );

  const compatible = form.blood_group ? CAN_RECEIVE_FROM[form.blood_group].filter((g) => g !== form.blood_group) : [];

  return (
    <>
      <PageHeader
        tone="emergency"
        icon="bolt"
        eyebrow="Emergency"
        title="Emergency Blood Request"
        text="No account needed. See every available donor with the blood group you need, call them directly and send a request in one tap."
      />

      <div className="container page page-mid">
        {step === "details" && (
          <form className="card form emergency-form reveal" onSubmit={findDonors}>
            {error && <p className="alert alert-error">{error}</p>}

            <div className="field">
              <label>Blood group needed *</label>
              <div className="group-picker" role="radiogroup" aria-label="Blood group">
                {BLOOD_GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={form.blood_group === g}
                    className={form.blood_group === g ? "on" : ""}
                    onClick={() => setForm((f) => ({ ...f, blood_group: g }))}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="em-name">Your name *</label>
                <input id="em-name" value={form.requester_name} onChange={set("requester_name")} autoComplete="name" required />
              </div>
              <div className="field">
                <label htmlFor="em-phone">Your phone (donors will call this) *</label>
                <input id="em-phone" type="tel" inputMode="tel" value={form.contact_number} onChange={set("contact_number")}
                  placeholder="01XXXXXXXXX" autoComplete="tel" required />
              </div>

              <div className="field span-2">
                <label htmlFor="em-hospital">Hospital *</label>
                <input id="em-hospital" value={form.hospital_name} onChange={set("hospital_name")}
                  placeholder="e.g. Dhaka Medical College Hospital" required />
              </div>
              <div className="field span-2">
                <button type="button" className="btn btn-outline btn-block" onClick={useMyLocation} disabled={locating}>
                  {locating ? <span className="spinner" /> : <><Icon name="pin" size={16} /> Use my location</>}
                </button>
              </div>
              <div className="field">
                <label htmlFor="em-district">District *</label>
                <input id="em-district" value={form.district} onChange={set("district")} placeholder="e.g. Dhaka" list="bd-districts" autoComplete="off" required />
                <datalist id="bd-districts">
                  {DISTRICTS.map((d) => <option key={d} value={d} />)}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="em-city">Area *</label>
                <input id="em-city" value={form.city} onChange={set("city")} placeholder="e.g. Shahbag" required />
              </div>

              <div className="field">
                <label htmlFor="em-units">Bags needed</label>
                <select id="em-units" value={form.units_needed} onChange={set("units_needed")}>
                  {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="em-patient">Patient name (optional)</label>
                <input id="em-patient" value={form.patient_name} onChange={set("patient_name")} />
              </div>

              <div className="field span-2">
                <label htmlFor="em-note">Note for donors (optional)</label>
                <textarea id="em-note" rows="2" maxLength={500} value={form.additional_message} onChange={set("additional_message")}
                  placeholder="Ward / bed number, who to ask for at the hospital..." />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
              {loading ? <span className="spinner" /> : <><Icon name="search" size={18} /> Find matching donors</>}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ alignSelf: "center" }}
              onClick={() => {
                localStorage.removeItem("emergencyForm");
                setForm({
                  requester_name: user?.full_name || "",
                  contact_number: "",
                  blood_group: "",
                  units_needed: 1,
                  patient_name: "",
                  hospital_name: "",
                  district: "",
                  city: "",
                  additional_message: "",
                });
              }}
            >
              Clear saved details
            </button>
          </form>
        )}

        {step === "donors" && (
          <>
            <div className="card emergency-summary">
              <span className="blood-badge blood-badge-lg">{form.blood_group}</span>
              <div className="grow">
                <b>{form.units_needed} bag(s) at {form.hospital_name}</b>
                <small>{form.city}, {form.district} · donors will call {form.requester_name} on {form.contact_number}</small>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep("details")}>
                <Icon name="edit" size={15} /> Edit
              </button>
            </div>

            <div className="section-head emergency-head">
              <div>
                <h2>{donors.length} available {form.blood_group} donor{donors.length === 1 ? "" : "s"}</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Call a donor directly, or send a request. Donors who accept get your number and call you.
                </p>
              </div>
              {donors.length > 0 && (
                <SendButton
                  label={`Send to all ${donors.length}`}
                  state={sent.all}
                  busy={busy === "all"}
                  onClick={() => sendTo(null)}
                />
              )}
            </div>

            {donors.length === 0 && (
              <div className="empty">
                <div className="empty-icon">🩸</div>
                <h3>No {form.blood_group} donor is available right now</h3>
                <p>
                  Send an open request: every {form.blood_group} donor sees it as soon as they become available.
                  {compatible.length > 0 && <> {form.blood_group} patients can also receive {compatible.join(", ")}.</>}
                </p>
                <SendButton label="Send open request" state={sent.all} busy={busy === "all"} onClick={() => sendTo(null)} />
              </div>
            )}

            {donors.length > 0 && (
              <div className="chips" style={{ marginBottom: 16 }}>
                <button type="button" className={`chip${areaFilter === "all" ? " active" : ""}`} onClick={() => setAreaFilter("all")}>
                  All donors ({donors.length})
                </button>
                <button type="button" className={`chip${areaFilter === "area" ? " active" : ""}`} onClick={() => setAreaFilter("area")}>
                  Same area ({donors.filter((d) => d.same_city).length})
                </button>
                <button type="button" className={`chip${areaFilter === "district" ? " active" : ""}`} onClick={() => setAreaFilter("district")}>
                  Same district ({donors.filter((d) => d.same_district).length})
                </button>
              </div>
            )}

            {donors.length > 0 && visibleDonors.length === 0 && (
              <div className="empty">
                <h3>No donor in this filter</h3>
                <p>Try "All donors" — donors from nearby districts can still help.</p>
              </div>
            )}

            <div className="donor-grid">
              {visibleDonors.map((d, i) => {
                const s = sent[String(d.user_id)];
                return (
                  <div className={`card donor-card emergency-donor reveal${s?.status === "accepted" ? " is-accepted" : ""}`}
                    style={{ "--i": i % 8 }} key={d.user_id}>
                    <div className="donor-top">
                      <span className="avatar">{d.full_name.charAt(0).toUpperCase()}</span>
                      <span className="blood-badge">{d.blood_group}</span>
                    </div>
                    <h3>{d.full_name}</h3>
                    <p className="donor-location">
                      {d.city}, {d.district}
                      {d.same_district && <span className="near-tag">{d.same_city ? "Same area" : "Same district"}</span>}
                    </p>
                    <a href={`tel:${d.phone}`} className="donor-phone">
                      <Icon name="phone" size={16} /> {d.phone}
                    </a>
                    <div className="donor-actions">
                      <a href={`tel:${d.phone}`} className="btn btn-outline btn-sm">Call</a>
                      <SendButton label="Send request" state={s} busy={busy === String(d.user_id)} onClick={() => sendTo(d)} small />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}

// "Send request" button that turns into the live status once sent
function SendButton({ label, state, busy, onClick, small }) {
  if (state && state.status !== "declined" && state.status !== "cancelled") {
    const st = STATUS[state.status] || STATUS.pending;
    return (
      <a className={`badge badge-${st.cls} status-chip`} href={`/track/${state.code}`}>
        {state.status === "accepted" ? <Icon name="check" size={14} strokeWidth={2.6} /> : null}
        {st.label}
      </a>
    );
  }
  return (
    <button type="button" className={`btn btn-primary${small ? " btn-sm" : ""}`} onClick={onClick} disabled={busy}>
      {busy ? <span className="spinner" /> : state?.status === "declined" ? "Declined · send again" : label}
    </button>
  );
}