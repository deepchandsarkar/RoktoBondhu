import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  // Close the avatar menu when clicking outside it
  useEffect(() => {
    function onDown(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function handleLogout() {
    setOpen(false);
    logout();
    navigate("/");
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="logo">
          RoktoBondhu
        </Link>

        <nav className="nav-links">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/find-donors">Find Donors</NavLink>
          <NavLink to="/how-it-works">How It Works</NavLink>
          <NavLink to="/about">About</NavLink>
        </nav>

        <div className="nav-right">
          {user ? (
            <div className="avatar-menu" ref={menuRef}>
              <button
                type="button"
                className="avatar-btn"
                aria-label="Account menu"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
              >
                {user.full_name?.charAt(0)?.toUpperCase()}
              </button>

              {open && (
                <div className="dropdown" onClick={() => setOpen(false)}>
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
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">Login</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Register</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
