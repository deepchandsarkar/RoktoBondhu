import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { DISTRICTS } from "../data/districts.js";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function FindDonors() {
  const { user } = useAuth();

  const [urlParams] = useSearchParams();
  // ?blood_group=O%2B from the home page's blood guide pre-fills the search
  const [filters, setFilters] = useState({ blood_group: urlParams.get("blood_group") || "", location: "" });
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function search(current) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (current.blood_group) params.set("blood_group", current.blood_group);
      if (current.location.trim()) params.set("location", current.location.trim());

      const data = await api(`/api/donors?${params.toString()}`, { auth: false });
      setDonors(data.donors);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Load everyone when the page opens
  useEffect(() => {
    search(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    search(filters);
  }

  return (
    <>
      <PageHeader eyebrow="Donors" title="Find a Donor" text="Search for potential donors by blood group and location.">
        <form className="card search-bar reveal" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="blood_group">Blood Group</label>
            <select
              id="blood_group"
              value={filters.blood_group}
              onChange={(e) => setFilters((f) => ({ ...f, blood_group: e.target.value }))}
            >
              <option value="">All Blood Groups</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="location">Location</label>
            <input
              id="location"
              type="text"
              placeholder="e.g. Mirpur, Dhaka"
              value={filters.location}
              onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
              list="bd-districts"
              autoComplete="off"
            />
            <datalist id="bd-districts">
              {DISTRICTS.map((d) => <option key={d} value={d} />)}
            </datalist>
          </div>

          <button type="submit" className="btn btn-primary">Search Donors</button>
        </form>
      </PageHeader>

      <section className="container page">
        {error && <p className="alert alert-error">{error}</p>}
        {loading && (
          <div className="donor-grid">
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 250 }} />)}
          </div>
        )}
        {!loading && !error && donors.length === 0 && (
          <p className="muted center">No donors found. Try a different blood group or location.</p>
        )}

        {!loading && <div className="donor-grid">
          {donors.map((d, i) => {
            const isMe = user && user.id === d.user_id;

            return (
              <div className="card card-hover donor-card reveal" style={{ "--i": i % 8 }} key={d.user_id}>
                <div className="donor-top">
                  <span className="avatar">{d.full_name?.charAt(0)?.toUpperCase()}</span>
                  <span className="blood-badge">{d.blood_group}</span>
                </div>

                <h3>{d.full_name}</h3>
                <p className="donor-location">
                  {d.city}, {d.district}
                </p>
                <p className={`donor-status ${d.is_available ? "on" : "off"}`}>
                  <span className="dot" /> {d.is_available ? "Available" : "Unavailable"}
                </p>

                <Link to={`/donors/${d.user_id}`} className="btn btn-outline btn-block btn-sm">
                  View Profile →
                </Link>

                {d.is_available && !isMe && (
                  <Link
                    to={user ? `/create-request?donor=${d.user_id}` : "/login"}
                    state={user ? undefined : { from: `/create-request?donor=${d.user_id}` }}
                    className="btn btn-primary btn-block btn-sm"
                  >
                    Request for Blood
                  </Link>
                )}
              </div>
            );
          })}
        </div>}
      </section>
    </>
  );
}
