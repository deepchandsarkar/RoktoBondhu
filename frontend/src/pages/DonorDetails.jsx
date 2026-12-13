import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function DonorDetails() {
  const { id } = useParams();
  const { user } = useAuth();

  const [donor, setDonor] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/donors/${id}`, { auth: false })
      .then((data) => setDonor(data.donor))
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <div className="container page page-narrow">
        <p className="alert alert-error">{error}</p>
        <Link to="/find-donors">← Back to donors</Link>
      </div>
    );
  }

  if (!donor) return <p className="loading-block"><span className="spinner spinner-lg" />Loading...</p>;

  const isMe = user && user.id === donor.user_id;

  return (
    <div className="container page page-narrow">
      <Link to="/find-donors" className="back-link">← Back to donors</Link>

      <div className="card reveal">
        <div className="profile-header">
          <span className="avatar avatar-lg">{donor.full_name?.charAt(0)?.toUpperCase()}</span>
          <div>
            <h2>{donor.full_name}</h2>
            <p className="muted">
              {donor.city}, {donor.district}
            </p>
            <span className={`badge ${donor.is_available ? "badge-accepted" : "badge-cancelled"}`}>
              {donor.is_available ? "Available" : "Unavailable"}
            </span>
          </div>
          <span className="blood-badge blood-badge-lg">{donor.blood_group}</span>
        </div>

        <dl className="details">
          <div>
            <dt>Blood group</dt>
            <dd>{donor.blood_group}</dd>
          </div>
          <div>
            <dt>Last donation</dt>
            <dd>{donor.last_donation_date || "Not recorded"}</dd>
          </div>
        </dl>

        <p className="note">Contact details are shared only after the donor accepts your request.</p>

        {donor.is_available && !isMe && (
          <Link
            to={user ? `/create-request?donor=${donor.user_id}` : "/login"}
            state={user ? undefined : { from: `/create-request?donor=${donor.user_id}` }}
            className="btn btn-primary btn-block"
          >
            Request for Blood
          </Link>
        )}
      </div>
    </div>
  );
}
