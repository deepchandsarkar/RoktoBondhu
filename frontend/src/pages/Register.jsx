import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import Icon from "../components/Icons.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    role: "donor",
    full_name: "",
    email: "",
    phone: "",
    password: "",
    blood_group: "",
    district: "",
    city: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await api("/api/auth/register", { method: "POST", body: form, auth: false });
      login(data.token, data.user);
      navigate(data.user.role === "donor" ? "/profile" : "/find-donors");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const isDonor = form.role === "donor";

  return (
    <div className="container auth-wrap">
      <div className="auth-card wide reveal">
      <div className="page-heading">
        <div className="auth-icon"><Icon name="heart" size={26} /></div>
        <h1>Create your account</h1>
        <p>Join RoktoBondhu as a donor or as someone who needs blood.</p>
      </div>

      <form className="card form" onSubmit={handleSubmit}>
        {error && <p className="alert alert-error">{error}</p>}

        <div className="segmented" role="group" aria-label="Account type">
          <button
            type="button"
            className={isDonor ? "active" : ""}
            onClick={() => setForm((p) => ({ ...p, role: "donor" }))}
          >
            I want to donate
          </button>
          <button
            type="button"
            className={!isDonor ? "active" : ""}
            onClick={() => setForm((p) => ({ ...p, role: "seeker" }))}
          >
            I need blood
          </button>
        </div>

        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="full_name">Full name</label>
            <input id="full_name" name="full_name" type="text" value={form.full_name} onChange={handleChange} required />
          </div>

          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" value={form.email} onChange={handleChange} required />
          </div>

          <div className="field">
            <label htmlFor="phone">Phone number</label>
            <input id="phone" name="phone" type="tel" value={form.phone} onChange={handleChange} required />
          </div>

          <div className="field span-2">
            <label htmlFor="password">Password (at least 6 characters)</label>
            <input id="password" name="password" type="password" minLength={6} value={form.password} onChange={handleChange} required />
          </div>

          {isDonor && (
            <>
              <div className="field span-2">
                <label htmlFor="blood_group">Blood group</label>
                <select id="blood_group" name="blood_group" value={form.blood_group} onChange={handleChange} required>
                  <option value="">Select blood group</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="district">District</label>
                <input id="district" name="district" type="text" value={form.district} onChange={handleChange} required />
              </div>

              <div className="field">
                <label htmlFor="city">City</label>
                <input id="city" name="city" type="text" value={form.city} onChange={handleChange} required />
              </div>
            </>
          )}
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? "Creating account..." : "Create account"}
        </button>

        <p className="form-links">
          <span>
            Already have an account? <Link to="/login">Log in</Link>
          </span>
        </p>
      </form>
      </div>
    </div>
  );
}
