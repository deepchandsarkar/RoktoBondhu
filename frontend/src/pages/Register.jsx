import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import Icon from "../components/Icons.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import GoogleButton from "../components/GoogleButton.jsx";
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
  const [sentTo, setSentTo] = useState(""); // set when a confirmation link is needed
  const [emailSent, setEmailSent] = useState(true); // did the server actually send it?
  const [serverMessage, setServerMessage] = useState("");
  const [resendInfo, setResendInfo] = useState("");
  const [resending, setResending] = useState(false);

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
      if (data.needs_verification) {
        setSentTo(data.email);
        setEmailSent(data.email_sent !== false);
        setServerMessage(data.message || "");
        return;
      }
      login(data.token, data.user);
      navigate(data.user.role === "donor" ? "/profile" : "/find-donors");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle(credential) {
    setError("");
    // Google gives name + verified email, but not phone / blood group / area,
    // so those still come from the form above.
    if (!form.phone) {
      setError("Add your phone number above first, then tap Continue with Google again.");
      return;
    }
    if (form.role === "donor" && (!form.blood_group || !form.district || !form.city)) {
      setError("Donors: choose your blood group and add district + city above first, then tap Continue with Google again.");
      return;
    }
    setLoading(true);
    try {
      const data = await api("/api/auth/google", {
        method: "POST",
        body: {
          credential,
          role: form.role,
          phone: form.phone,
          blood_group: form.blood_group,
          district: form.district,
          city: form.city,
        },
        auth: false,
      });
      login(data.token, data.user);
      navigate(data.user.role === "donor" ? "/profile" : "/find-donors");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const isDonor = form.role === "donor";

  async function resend() {
    setResendInfo("");
    setResending(true);
    try {
      const data = await api("/api/auth/resend-verification", { method: "POST", body: { email: sentTo }, auth: false });
      setResendInfo(data.message);
      setEmailSent(true);
    } catch (err) {
      setResendInfo(err.message);
    } finally {
      setResending(false);
    }
  }

  if (sentTo) {
    return (
      <div className="container auth-wrap">
        <div className="auth-card reveal">
          <div className="page-heading">
            <div className="auth-icon"><Icon name="mail" size={26} /></div>
            <h1>{emailSent ? "Check your email" : "Email could not be sent"}</h1>
            {emailSent ? (
              <p>We sent a confirmation link to <b>{sentTo}</b>. Click it to activate your account.</p>
            ) : (
              <p>Your account was created for <b>{sentTo}</b>, but no confirmation email was sent.</p>
            )}
          </div>
          <div className="card form">
            {emailSent ? (
              <p className="alert alert-info">Can't find it? Look in Spam or Promotions. The link works for 24 hours.</p>
            ) : (
              <p className="alert alert-error">{serverMessage || "The confirmation email could not be sent. Please try Resend, or contact the admin."}</p>
            )}
            {resendInfo && <p className="alert alert-info">{resendInfo}</p>}
            <button type="button" className="btn btn-block" onClick={resend} disabled={resending}>
              {resending ? "Sending..." : "Resend confirmation email"}
            </button>
            <Link to="/login" className="btn btn-primary btn-block">Go to login</Link>
          </div>
        </div>
      </div>
    );
  }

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
            <label htmlFor="password">Password (at least 8 characters)</label>
            <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} value={form.password} onChange={handleChange} required />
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

        <p style={{ textAlign: "center", margin: "14px 0 8px", opacity: 0.7 }}>
          or sign up with Google (fill phone{form.role === "donor" ? ", blood group, district and city" : ""} above first)
        </p>
        <GoogleButton onCredential={handleGoogle} text="signup_with" />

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