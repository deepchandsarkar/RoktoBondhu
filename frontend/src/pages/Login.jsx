import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import Icon from "../components/Icons.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import GoogleButton from "../components/GoogleButton.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [info, setInfo] = useState("");

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setUnverified(false);
    setLoading(true);

    try {
      const data = await api("/api/auth/login", { method: "POST", body: form, auth: false });
      login(data.token, data.user);
      // Admins go straight to the admin panel; everyone else back to where they were
      const from = location.state?.from;
      if (data.user.role === "admin") navigate(from?.startsWith("/admin") ? from : "/admin", { replace: true });
      else navigate(from && !from.startsWith("/admin") ? from : "/", { replace: true });
    } catch (err) {
      setError(err.message);
      setUnverified(err.code === "EMAIL_NOT_VERIFIED");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle(credential) {
    setError("");
    setInfo("");
    setUnverified(false);
    setLoading(true);
    try {
      const data = await api("/api/auth/google", { method: "POST", body: { credential }, auth: false });
      login(data.token, data.user);
      const from = location.state?.from;
      if (data.user.role === "admin") navigate(from?.startsWith("/admin") ? from : "/admin", { replace: true });
      else navigate(from && !from.startsWith("/admin") ? from : "/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setInfo("");
    try {
      const data = await api("/api/auth/resend-verification", { method: "POST", body: { email: form.email }, auth: false });
      setInfo(data.message);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container auth-wrap">
      <div className="auth-card reveal">
        <div className="page-heading">
          <div className="auth-icon"><Icon name="drop" size={26} /></div>
          <h1>Welcome back</h1>
          <p>Log in to your RoktoBondhu account.</p>
        </div>

        <Link to="/emergency" className="emergency-callout" style={{ marginBottom: 16 }}>
          <span className="pulse-dot red" />
          <span><b>Emergency?</b> Request blood without logging in.</span>
          <Icon name="arrow" size={18} />
        </Link>

        <form className="card form" onSubmit={handleSubmit}>
          {error && <p className="alert alert-error">{error}</p>}
          {unverified && (
            <button type="button" className="btn btn-block" onClick={resend}>
              Resend confirmation email
            </button>
          )}
          {info && <p className="alert alert-success">{info}</p>}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" value={form.email} onChange={handleChange} required />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <PasswordInput id="password" name="password" autoComplete="current-password" value={form.password} onChange={handleChange} required />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? <span className="spinner" /> : "Log in"}
          </button>

          <p style={{ textAlign: "center", margin: "14px 0 8px", opacity: 0.7 }}>or</p>
          <GoogleButton onCredential={handleGoogle} text="signin_with" />

          <p className="form-links">
            <Link to="/forgot-password">Forgot password?</Link>
            <span>
              New here? <Link to="/register">Create an account</Link>
            </span>
          </p>
        </form>
      </div>
    </div>
  );
}