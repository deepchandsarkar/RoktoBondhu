import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Gallery from "../components/Gallery.jsx";

export default function Home() {
  const { user } = useAuth();

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>
            Donate blood, <span>save lives</span>
          </h1>
          <p className="hero-text">
            RoktoBondhu connects people who need blood with donors nearby. Find a donor in
            seconds, or register to become one.
          </p>
          <div className="hero-actions">
            <Link to="/find-donors" className="btn btn-primary">Find a donor</Link>
            {!user && <Link to="/register" className="btn btn-outline">Become a donor</Link>}
            {user && <Link to="/create-request" className="btn btn-outline">Create a request</Link>}
          </div>
        </div>
      </section>

      <Gallery />

      <section className="container page">
        <div className="feature-grid">
          <div className="card feature">
            <h3>Search by blood group</h3>
            <p>Filter available donors by blood group and location, and see who is ready to help.</p>
          </div>
          <div className="card feature">
            <h3>Request in a minute</h3>
            <p>Post a request for your patient, or send it straight to one donor.</p>
          </div>
          <div className="card feature">
            <h3>Privacy first</h3>
            <p>Phone numbers stay hidden until a donor accepts your request.</p>
          </div>
        </div>
      </section>
    </>
  );
}