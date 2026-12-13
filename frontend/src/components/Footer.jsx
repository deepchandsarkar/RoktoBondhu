import { Link } from "react-router-dom";
import Logo from "./Logo.jsx";

// Small one-row footer with a short message. <main> is at least one screen tall,
// so the footer only shows once you scroll to the very end of a page.
export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <Logo />
        <p className="footer-message">
          Every drop counts. Thank you for being someone's <span>RoktoBondhu</span> ❤
        </p>
        <span className="footer-copy">© {new Date().getFullYear()} RoktoBondhu · <Link to="/privacy">Privacy</Link></span>
      </div>
    </footer>
  );
}