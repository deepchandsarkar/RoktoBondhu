import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import Icon from "../components/Icons.jsx";
import { useAuth } from "../context/AuthContext.jsx";

// Opened from the link in the confirmation email: /verify-email/<token>
export default function VerifyEmail() {
  const { token } = useParams();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", message: "" });
  const started = useRef(false); // React dev mode runs effects twice; the link works only once

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api("/api/auth/verify-email", { method: "POST", body: { token }, auth: false })
      .then((data) => {
        login(data.token, data.user);
        setState({ status: "ok", message: data.message });
        setTimeout(() => navigate(data.user.role === "donor" ? "/profile" : "/find-donors", { replace: true }), 1500);
      })
      .catch((err) => setState({ status: "error", message: err.message }));
  }, [token, login, navigate]);

  return (
    <div className="container auth-wrap">
      <div className="auth-card reveal">
        <div className="page-heading">
          <div className="auth-icon"><Icon name={state.status === "error" ? "ban" : "check"} size={26} /></div>
          <h1>{state.status === "loading" ? "Confirming your email..." : state.status === "ok" ? "Email confirmed" : "Link problem"}</h1>
          {state.message && <p>{state.message}</p>}
        </div>
        {state.status === "error" && (
          <div className="card form">
            <Link to="/login" className="btn btn-primary btn-block">Go to login</Link>
          </div>
        )}
      </div>
    </div>
  );
}