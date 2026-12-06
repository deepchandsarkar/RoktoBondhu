import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import PageHeader from "../components/PageHeader.jsx";
import DatePicker from "../components/DatePicker.jsx";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function CreateBloodRequest() {
  const navigate = useNavigate();

  // /create-request?donor=5  ->  the request goes straight to donor 5
  const [searchParams] = useSearchParams();
  const donorId = searchParams.get("donor");
  const [donor, setDonor] = useState(null);

  const [formData, setFormData] = useState({
    patient_name: "",
    blood_group: "",
    units_needed: 1,
    hospital_name: "",
    district: "",
    city: "",
    contact_number: "",
    required_date: "",
    additional_message: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // If a donor was chosen, load them and lock the blood group to theirs
  useEffect(() => {
    if (!donorId) return;

    api(`/api/donors/${donorId}`, { auth: false })
      .then((data) => {
        setDonor(data.donor);
        setFormData((previous) => ({
          ...previous,
          blood_group: data.donor.blood_group,
          district: previous.district || data.donor.district,
          city: previous.city || data.donor.city,
        }));
        if (!data.donor.is_available) setError("This donor is not available right now.");
      })
      .catch((err) => setError(err.message));
  }, [donorId]);

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const data = await api("/api/blood-requests", {
        method: "POST",
        body: {
          ...formData,
          units_needed: Number(formData.units_needed),
          donor_id: donorId ? Number(donorId) : undefined,
        },
      });

      setSuccess(data.message);
      setTimeout(() => navigate("/my-requests"), 1200);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Request blood" title="Create Blood Request" text="Fill in the information below to request blood for a patient." />

      <div className="container page page-narrow">
        {donor && (
          <p className="alert alert-info">
            This request will be sent to <strong>{donor.full_name}</strong> ({donor.blood_group},{" "}
            {donor.city}). Leave the donor out to post an open request instead.
          </p>
        )}

        <form className="card form reveal" onSubmit={handleSubmit}>
          {error && <p className="alert alert-error">{error}</p>}
          {success && <p className="alert alert-success">{success}</p>}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="patient_name">Patient name</label>
              <input
                id="patient_name"
                name="patient_name"
                type="text"
                value={formData.patient_name}
                onChange={handleChange}
                placeholder="Enter patient name"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="blood_group">Blood group</label>
              <select
                id="blood_group"
                name="blood_group"
                value={formData.blood_group}
                onChange={handleChange}
                disabled={Boolean(donor)}
                required
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="units_needed">Units needed</label>
              <input
                id="units_needed"
                name="units_needed"
                type="number"
                min="1"
                max="10"
                value={formData.units_needed}
                onChange={handleChange}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="required_date">Required date</label>
              <DatePicker
                id="required_date"
                name="required_date"
                mode="future"
                value={formData.required_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="field span-2">
              <label htmlFor="hospital_name">Hospital name</label>
              <input
                id="hospital_name"
                name="hospital_name"
                type="text"
                value={formData.hospital_name}
                onChange={handleChange}
                placeholder="Enter hospital name"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="district">District</label>
              <input id="district" name="district" type="text" value={formData.district} onChange={handleChange} placeholder="Enter district" required />
            </div>

            <div className="field">
              <label htmlFor="city">City</label>
              <input id="city" name="city" type="text" value={formData.city} onChange={handleChange} placeholder="Enter city" required />
            </div>

            <div className="field span-2">
              <label htmlFor="contact_number">Contact number</label>
              <input
                id="contact_number"
                name="contact_number"
                type="tel"
                value={formData.contact_number}
                onChange={handleChange}
                placeholder="Enter contact number"
                required
              />
            </div>

            <div className="field span-2">
              <label htmlFor="additional_message">Additional message (optional)</label>
              <textarea
                id="additional_message"
                name="additional_message"
                rows="3"
                maxLength="500"
                value={formData.additional_message}
                onChange={handleChange}
                placeholder="Any additional information..."
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading || Boolean(success)}>
            {loading ? "Submitting..." : "Submit Blood Request"}
          </button>
        </form>
      </div>
    </>
  );
}
