import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import Icon from "../../components/Icons.jsx";
import Logo from "../../components/Logo.jsx";
import ThemeToggle from "../../components/ThemeToggle.jsx";

const NAV = [
  { to: "/admin", end: true, icon: "grid", label: "Dashboard" },
  { to: "/admin/users", icon: "users", label: "Users" },
  { to: "/admin/events", icon: "calendar", label: "Events" },
  { to: "/admin/requests", icon: "drop", label: "Blood requests" },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to))) || NAV[0];

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar${open ? " open" : ""}`}>
        <Logo to="/admin" tag="Admin" />
        <nav className="admin-nav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <Icon name={n.icon} size={19} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="admin-sidebar-foot admin-nav">
          <Link to="/"><Icon name="home" size={19} /> View website</Link>
          <a href="#logout" onClick={(e) => { e.preventDefault(); logout(); navigate("/login"); }}>
            <Icon name="logout" size={19} /> Log out
          </a>
        </div>
      </aside>
      {open && <div className="admin-scrim" onClick={() => setOpen(false)} />}

      <div className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="btn btn-ghost btn-icon admin-menu-btn" aria-label="Menu" onClick={() => setOpen(true)}>
            <Icon name="menu" />
          </button>
          <h1>{current.label}</h1>
          <ThemeToggle />
          <div className="admin-who">
            <span className="avatar avatar-sm" style={{ background: "var(--violet-soft)", color: "var(--violet)" }}>
              {user?.full_name?.charAt(0)?.toUpperCase()}
            </span>
            <span>{user?.full_name}</span>
          </div>
        </header>

        <div key={pathname} className="admin-content route-view">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
