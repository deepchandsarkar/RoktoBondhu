import { useState } from "react";
import { Link } from "react-router-dom";
import { BLOOD_GROUPS, CAN_GIVE_TO, CAN_RECEIVE_FROM } from "../data/blood.js";
import Icon from "./Icons.jsx";

const ELIGIBILITY = [
  { icon: "users", title: "Age 18–60", text: "Healthy adults; some blood banks accept up to 65." },
  { icon: "heart", title: "Weight 45–50 kg+", text: "Most blood banks ask for at least 50 kg, some accept 45 kg." },
  { icon: "calendar", title: "Every 3–4 months", text: "Wait 3–4 months between whole-blood donations (women usually 4+)." },
  { icon: "shield", title: "Feeling well", text: "No fever, cold or recent illness on the day you donate." },
];

// Blood group compatibility (click a group) + who can donate. For everyone, no login.
export default function BloodGuide() {
  const [group, setGroup] = useState("O+");

  return (
    <section className="container home-section">
      <div className="section-head reveal">
        <div>
          <p className="eyebrow">Know your blood</p>
          <h2>Who can give to whom?</h2>
        </div>
      </div>

      <div className="guide-grid">
        <div className="card reveal">
          <div className="group-picker small" role="radiogroup" aria-label="Choose a blood group">
            {BLOOD_GROUPS.map((g) => (
              <button key={g} type="button" role="radio" aria-checked={group === g} className={group === g ? "on" : ""} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>

          <div className="compat">
            <div>
              <h3>{group} can receive from</h3>
              <div className="compat-row">
                {BLOOD_GROUPS.map((g) => (
                  <span key={g} className={`compat-pill${CAN_RECEIVE_FROM[group].includes(g) ? " yes" : ""}`}>{g}</span>
                ))}
              </div>
            </div>
            <div>
              <h3>{group} can give to</h3>
              <div className="compat-row">
                {BLOOD_GROUPS.map((g) => (
                  <span key={g} className={`compat-pill${CAN_GIVE_TO[group].includes(g) ? " yes give" : ""}`}>{g}</span>
                ))}
              </div>
            </div>
          </div>
          <p className="muted small-print">
            Red blood cell compatibility. The hospital always cross-matches before a transfusion.{" "}
            <Link to={`/find-donors?blood_group=${encodeURIComponent(group)}`}>Find {group} donors →</Link>
          </p>
        </div>

        <div className="card reveal" style={{ "--i": 1 }}>
          <h3 style={{ marginBottom: 16 }}>Can I donate?</h3>
          <div className="eligibility">
            {ELIGIBILITY.map((e) => (
              <div key={e.title}>
                <span className="feature-icon small"><Icon name={e.icon} size={18} /></span>
                <div>
                  <b>{e.title}</b>
                  <small>{e.text}</small>
                </div>
              </div>
            ))}
          </div>
          <p className="muted small-print">General guidance only. The blood bank does a short health check before every donation.</p>
          <div className="hotline">
            <Icon name="phone" size={18} />
            <span>Life-threatening emergency? Call the national emergency number <b>999</b>.</span>
            <a href="tel:999" className="btn btn-primary btn-sm">Call 999</a>
          </div>
        </div>
      </div>
    </section>
  );
}
