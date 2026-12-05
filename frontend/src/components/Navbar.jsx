import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false); // the phone menu
  const [userOpen, setUserOpen] = useState(false); // the avatar dropdown
  const [scrolled, setScrolled] = useState(false);
  const userRef = useRef(null);
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");

  // Slightly smaller bar with a shadow once you scroll down
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close both menus whenever the page changes
  useEffect(() => {
    setMenuOpen(false);
    setUserOpen(false);
  }, [location.pathname]);

  // Close the avatar dropdown when clicking outside it
  useEffect(() => {
    function onDown(e) {
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Light / dark switch: remembered in this browser
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    root.classList.add("theme-fade");
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      // storage blocked: the switch still works for this visit
    }
    setTheme(next);
    setTimeout(() => root.classList.remove("theme-fade"), 450);
  }

  function handleLogout() {
    setUserOpen(false);
    logout();
    navigate("/");
  }

  return (
    <header className={`navbar${scrolled ? " navbar-scrolled" : ""}`}>
      <div className="container navbar-inner">
        <Link to="/" className="logo">
          <svg className="logo-drop" width="22" height="26" viewBox="0 0 24 28" aria-hidden="true">
            <path d="M12 1C12 1 3.5 11 3.5 17a8.5 8.5 0 0 0 17 0C20.5 11 12 1 12 1Z" fill="currentColor" />
            <path d="M12 14v7M8.5 17.5h7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="logo-text">RoktoBondhu</span>
        </Link>

        <div className={`nav-panel${menuOpen ? " open" : ""}`}>
          <nav className="nav-links">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/find-donors">Find Donors</NavLink>
            <NavLink to="/how-it-works">How It Works</NavLink>
            <NavLink to="/about">About</NavLink>
          </nav>

          {!user && (
            <div className="nav-panel-auth">
              <Link to="/login" className="btn btn-ghost">Login</Link>
              <Link to="/register" className="btn btn-primary">Register</Link>
            </div>
          )}
        </div>

        <div className="nav-right">
          <button
            type="button"
            className="theme-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            <svg className="icon-moon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
            </svg>
            <svg className="icon-sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </button>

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
              </button>

              {userOpen && (
                <div className="dropdown">
                  <div className="dropdown-head">
                    <strong>{user.full_name}</strong>
                    <span>{user.email}</span>
                  </div>

                  {user.role === "donor" && <Link to="/profile">My Profile</Link>}
                  {user.role === "donor" && <Link to="/donor-requests">Requests For Me</Link>}
                  <Link to="/create-request">Create Request</Link>
                  <Link to="/my-requests">My Requests</Link>

                  <button type="button" onClick={handleLogout}>
                    Log out
                  </button>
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