import { useEffect, useState } from "react";
import { DISTRICTS } from "../data/districts.js";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import DatePicker from "../components/DatePicker.jsx";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function getFormData(profile) {
  return {
    full_name: profile.full_name || "",
    phone: profile.phone || "",
    blood_group: profile.blood_group || "",
    district: profile.district || "",
    city: profile.city || "",
    address: profile.address || "",
    last_donation_date: profile.last_donation_date || "", // already a plain "YYYY-MM-DD" string
  };
}

export default function DonorProfile() {
  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // LOAD PROFILE
  useEffect(() => {
    api("/api/donors/profile")
      .then((data) => {
        setProfile(data.profile);
        setFormData(getFormData(data.profile));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // EDIT: only unlocks the fields and clears messages. No request is sent.
  function handleEdit() {
    setFormData(getFormData(profile));
    setError("");
    setMessage("");
    setEditing(true);
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  }

  function handleCancel() {
    setFormData(getFormData(profile));
    setEditing(false);
    setError("");
    setMessage("");
  }

  // SAVE: the success message appears ONLY here, after the PUT succeeds.
  async function handleSave(e) {
    e.preventDefault();
    if (!editing || saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const data = await api("/api/donors/profile", {
        method: "PUT",
        body: { ...formData, last_donation_date: formData.last_donation_date || null },
      });

      setProfile(data.profile);
      setFormData(getFormData(data.profile));
      setEditing(false);
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // AVAILABILITY
  async function handleAvailability() {
    setError("");
    setMessage("");
    try {
      const next = !profile.is_available;
      const data = await api("/api/donors/profile/availability", {
        method: "PATCH",
        body: { is_available: next },
      });
      setProfile((previous) => ({ ...previous, is_available: next }));
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <p className="loading-block"><span className="spinner spinner-lg" />Loading your profile...</p>;

  if (!profile) {
    return (
      <div className="container page page-narrow">
        <p className="alert alert-error">{error || "Unable to load profile."}</p>
      </div>
    );
  }

  return (
    <>
      <PageHeader eyebrow="Your account" title="My Donor Profile" text="Manage your RoktoBondhu donor information." />

      <div className="container page page-narrow">
        {error && <p className="alert alert-error">{error}</p>}
        {message && <p className="alert alert-success">{message}</p>}

        <div className="card reveal">
          <div className="profile-header">
            <span className="avatar avatar-lg">{profile.full_name?.charAt(0)?.toUpperCase()}</span>
            <div>
              <h2>{profile.full_name}</h2>
              <p className="muted">{profile.email}</p>
              <span className={`badge ${profile.is_available ? "badge-accepted" : "badge-cancelled"}`}>
                {profile.is_available ? "Available" : "Unavailable"}
              </span>
            </div>
          </div>

          <form onSubmit={handleSave}>
            <fieldset className="profile-fields" disabled={!editing || saving}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="full_name">Full name</label>
                  <input id="full_name" name="full_name" type="text" value={formData.full_name} onChange={handleChange} required />
                </div>

                <div className="field">
                  <label htmlFor="phone">Phone number</label>
                  <input id="phone" name="phone" type="tel" value={formData.phone} onChange={handleChange} required />
                </div>

                <div className="field">
                  <label htmlFor="blood_group">Blood group</label>
                  <select id="blood_group" name="blood_group" value={formData.blood_group} onChange={handleChange} required>
                    {BLOOD_GROUPS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="last_donation_date">Last donation date</label>
                  <DatePicker
                    id="last_donation_date"
                    name="last_donation_date"
                    mode="past"
                    value={formData.last_donation_date}
                    onChange={handleChange}
                    placeholder="Not recorded"
                  />
                </div>

                <div className="field">
                  <label htmlFor="district">District</label>
                  <input id="district" name="district" type="text" value={formData.district} onChange={handleChange} list="bd-districts" autoComplete="off" required />
                  <datalist id="bd-districts">{DISTRICTS.map((d) => <option key={d} value={d} />)}</datalist>
                </div>

                <div className="field">
                  <label htmlFor="city">City</label>
                  <input id="city" name="city" type="text" value={formData.city} onChange={handleChange} required />
                </div>

                <div className="field span-2">
                  <label htmlFor="address">Area / Address (private)</label>
                  <input id="address" name="address" type="text" value={formData.address} onChange={handleChange} />
                </div>
              </div>
            </fieldset>

            {/* Different keys make React create a fresh button, so the Edit click can never turn into a submit */}
            <div className="form-actions">
              {!editing ? (
                <button key="edit-btn" type="button" className="btn btn-primary" onClick={handleEdit}>
                  Edit Profile
                </button>
              ) : (
                <>
                  <button key="save-btn" type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                  <button key="cancel-btn" type="button" className="btn btn-ghost" onClick={handleCancel} disabled={saving}>
                    Cancel
                  </button>
                </>
              )}
            </div>
          </form>

          <div className="section-divider">
            <h3>Donor availability</h3>
            <p className="muted">Control whether you appear as available in Find Donors.</p>
            <button type="button" className="btn btn-outline" onClick={handleAvailability}>
              {profile.is_available ? "Mark as Unavailable" : "Mark as Available"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
