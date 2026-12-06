import { Link } from "react-router-dom";

export default function Logo({ to = "/", tag }) {
  return (
    <Link to={to} className="logo">
      <svg className="logo-drop" width="24" height="28" viewBox="0 0 24 28" aria-hidden="true">
        <path d="M12 1C12 1 3.5 11 3.5 17a8.5 8.5 0 0 0 17 0C20.5 11 12 1 12 1Z" fill="currentColor" />
        <path d="M12 13.5v7M8.5 17h7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="logo-text">Rokto<span>Bondhu</span></span>
      {tag && <span className="admin-tag">{tag}</span>}
    </Link>
  );
}
