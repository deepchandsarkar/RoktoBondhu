import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader.jsx";

const STEPS = [
  { title: "Create an account", text: "Sign up as a donor if you want to give blood, or as a seeker if you need it." },
  { title: "Find or request", text: "Search donors by blood group and location, or post a request for your patient." },
  { title: "A donor says yes", text: "Matching donors see the request and accept. Your phone number is shared only then." },
  { title: "Donate and save a life", text: "Meet at the hospital, donate safely, and keep your availability updated." },
];

export default function HowItWorks() {
  return (
    <>
      <PageHeader eyebrow="Getting started" title="How It Works" text="Four simple steps from request to donation." />

      <div className="container page">
        <div className="steps">
          {STEPS.map((s, i) => (
            <div className="card card-hover step reveal" style={{ "--i": i }} key={s.title}>
              <span className="step-number">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>

        <div className="card how-emergency reveal">
          <div>
            <h3>In an emergency, skip all of this</h3>
            <p className="muted">
              No account needed: pick the blood group, see every available matching donor with their phone number,
              call them and send a request in one tap.
            </p>
          </div>
          <Link to="/emergency" className="btn btn-emergency">Emergency request</Link>
        </div>
      </div>
    </>
  );
}
