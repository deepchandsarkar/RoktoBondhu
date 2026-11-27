
import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="footer">
      <Link to="/" className="logo">
        <span className="logo-icon">✚</span> RoktoBondhu
      </Link>

      <span>
        © {new Date().getFullYear()} RoktoBondhu · A simple Project for help
      </span>
    </footer>
  );
}

export default Footer;
