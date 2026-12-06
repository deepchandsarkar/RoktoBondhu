import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../api.js";
import Gallery from "../components/Gallery.jsx";
import EventCard from "../components/EventCard.jsx";
import NearbyCare from "../components/NearbyCare.jsx";
import BloodGuide from "../components/BloodGuide.jsx";
import Icon from "../components/Icons.jsx";

function CountUp({ value }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!value) return setN(0);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(value);
    let raf;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min((t - start) / 1100, 1);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return n.toLocaleString();
}

const FEATURES = [
  { icon: "search", title: "Search by blood group", text: "Filter donors by blood group and location, and see who's ready to help right now." },
  { icon: "bolt", title: "Emergency mode", text: "No login: see matching donors with their phone numbers, call them and send a request in one tap." },
  { icon: "shield", title: "Privacy for normal requests", text: "For planned requests, phone numbers stay hidden until a donor accepts." },
];

export default function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    api("/api/stats", { auth: false }).then((d) => setStats(d.stats)).catch(() => {});
    api("/api/events?when=upcoming&limit=3").then((d) => setEvents(d.events)).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="hero-grid">
            <div>
              <Link to="/events" className="hero-pill reveal">
                <b>New</b> Free health events near you →
              </Link>
              <h1 className="reveal" style={{ "--i": 1 }}>
                Donate blood,<br /><span>save lives.</span>
              </h1>
              <p className="hero-text reveal" style={{ "--i": 2 }}>
                RoktoBondhu connects people who need blood with donors nearby. Find a donor in seconds,
                or register to become one.
              </p>
              <div className="hero-actions reveal" style={{ "--i": 3 }}>
                <Link to="/find-donors" className="btn btn-primary">
                  Find a donor <Icon name="arrow" size={18} />
                </Link>
                {!user && <Link to="/register" className="btn btn-outline">Become a donor</Link>}
                {user && user.role !== "admin" && <Link to="/create-request" className="btn btn-outline">Create a request</Link>}
                {user?.role === "admin" && <Link to="/admin" className="btn btn-outline">Open admin panel</Link>}
              </div>
            </div>

            {/* Our activities: photo slideshow of recent camps and events */}
            <Gallery variant="hero" />
          </div>

          <div className="stats-strip reveal">
            <div><strong><CountUp value={stats?.donors} /></strong><span>Registered donors</span></div>
            <div><strong><CountUp value={stats?.available} /></strong><span>Available now</span></div>
            <div><strong><CountUp value={stats?.matched} /></strong><span>Requests matched</span></div>
            <div><strong><CountUp value={stats?.upcoming_events} /></strong><span>Upcoming events</span></div>
          </div>
        </div>
      </section>

      <section className="container home-section">
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <div className="card card-hover feature reveal" style={{ "--i": i }} key={f.title}>
              <div className="feature-icon"><Icon name={f.icon} size={22} /></div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <NearbyCare />

      <BloodGuide />

      {events.length > 0 && (
        <section className="container home-section">
          <div className="section-head reveal">
            <div>
              <p className="eyebrow">Upcoming events</p>
              <h2>Free check-ups &amp; camps</h2>
            </div>
            <Link to="/events" className="btn btn-outline btn-sm">All events <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="event-grid">
            {events.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
          </div>
        </section>
      )}

      <section className="container home-section">
        <div className="cta-band reveal">
          <div>
            <h2>One donation can save up to three lives.</h2>
            <p>Join the network and get alerted when someone near you needs your blood group.</p>
          </div>
          <Link to={user ? "/find-donors" : "/register"} className="btn">
            {user ? "Find donors" : "Join as a donor"} <Icon name="arrow" size={18} />
          </Link>
        </div>
      </section>
    </>
  );
}