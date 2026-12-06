import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader.jsx";

const MISSION = [
  { n: "01", title: "Connect", text: "Helping seekers find available blood donors based on blood group and location." },
  { n: "02", title: "Support", text: "Making it easier for donors to receive and respond to blood donation requests." },
  { n: "03", title: "Protect", text: "Keeping donor contact information private until a request is accepted, except in emergencies." },
];

export default function About() {
  return (
    <>
      <PageHeader
        eyebrow="About us"
        title="Together, we can make every drop count."
        text="RoktoBondhu connects blood donors with people who need help."
      />

      <div className="container page">
        <section className="about-hero">
          <div className="about-content reveal">
            <h2>Why we built RoktoBondhu</h2>
            <p className="about-description">
              Finding a willing blood donor should never depend on luck or endless phone calls. RoktoBondhu puts
              available donors, people in need and free health events in one place.
            </p>
            <p className="about-description">
              Our mission is to build a community where helping someone becomes easier, faster, and more accessible.
            </p>
            <Link to="/find-donors" className="about-button">
              Find a donor <span>→</span>
            </Link>
          </div>

          <div className="about-visual reveal" style={{ "--i": 2 }}>
            <div className="about-image-wrapper">
              <img
                src="https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?w=1000"
                alt="Community volunteers working together"
              />
            </div>
            <div className="about-image-label">
              <span className="about-label-dot"></span>
              Together for humanity
            </div>
          </div>
        </section>

        <section className="about-mission">
          {MISSION.map((m, i) => (
            <div className="about-mission-card reveal" style={{ "--i": i }} key={m.n}>
              <span>{m.n}</span>
              <h3>{m.title}</h3>
              <p>{m.text}</p>
            </div>
          ))}
        </section>

        <section className="about-disclaimer reveal">
          <p>
            RoktoBondhu is a community connection platform, not a medical service. Always donate and receive blood
            through a licensed hospital or blood bank.
          </p>
        </section>
      </div>
    </>
  );
}
