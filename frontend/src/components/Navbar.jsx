import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import useEmergencyAlerts from "./useEmergencyAlerts.js";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false); // phone menu
  const [userOpen, setUserOpen] = useState(false); // avatar dropdown
  const [scrolled, setScrolled] = useState(false);
  const userRef = useRef(null);
  const emergencies = useEmergencyAlerts(); // donors only, 0 otherwise

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setUserOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onDown(e) {
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false);
    }
    const onKey = (e) => e.key === "Escape" && (setUserOpen(false), setMenuOpen(false));
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function handleLogout() {
    setUserOpen(false);
    logout();
    navigate("/");
  }

  return (
    <header className={`navbar${scrolled ? " navbar-scrolled" : ""}`}>
      <div className="container navbar-inner">
        <Logo />

        <div className={`nav-panel${menuOpen ? " open" : ""}`}>
          <nav className="nav-links">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/find-donors">Find Donors</NavLink>
            <NavLink to="/events">Events</NavLink>
            <NavLink to="/how-it-works">How It Works</NavLink>
            <NavLink to="/about">About</NavLink>
          </nav>

          {!user && (
            <div className="nav-panel-auth">
              <Link to="/login" className="btn btn-outline">Login</Link>
              <Link to="/register" className="btn btn-primary">Register</Link>
            </div>
          )}
        </div>

        <div className="nav-right">
          {user?.role !== "admin" && (
            <Link to="/emergency" className="btn btn-emergency btn-sm nav-emergency" aria-label="Emergency blood request">
              <span className="pulse-dot red" />
              <span className="nav-emergency-label">Emergency</span>
              <span className="nav-emergency-short">SOS</span>
            </Link>
          )}
          <ThemeToggle />

          {user ? (
            <div className="avatar-menu" ref={userRef}>
              <button
                type="button"
                className="avatar-btn"
                aria-label="Account menu"
                aria-expanded={userOpen}
                onClick={() => setUserOpen((o) => !o)}
              >
                {user.full_name?.charAt(0)?.toUpperCase()}
                {emergencies > 0 && <span className="avatar-dot" aria-label={`${emergencies} emergency requests`} />}
              </button>

              {userOpen && (
                <div className="dropdown">
                  <div className="dropdown-head">
                    <strong>{user.full_name}</strong>
                    <span>{user.email}</span>
                  </div>

                  {user.role === "admin" ? (
                    <Link to="/admin" className="dropdown-admin">Admin panel</Link>
                  ) : (
                    <>
                      {user.role === "donor" && <Link to="/profile">My Profile</Link>}
                      {user.role === "donor" && (
                        <Link to="/donor-requests">
                          Requests For Me
                          {emergencies > 0 && <span className="tab-alert">{emergencies} urgent</span>}
                        </Link>
                      )}
                      <Link to="/create-request">Create Request</Link>
                      <Link to="/my-requests">My Requests</Link>
                      <Link to="/my-events">My Events</Link>
                    </>
                  )}

                  <button type="button" onClick={handleLogout}>Log out</button>
                </div>
              )}
            </div>
          ) : (
            <div className="nav-auth">
              <Link to="/login" className="btn btn-ghost btn-sm">Login</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Register</Link>
            </div>
          )}
        </div>

        <button
          type="button"
          className={`menu-btn${menuOpen ? " open" : ""}`}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
    </header>
  );
}
