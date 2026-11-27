import express from "express";
import pool from "../config/db.js";
import authMiddleware, { requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const isPlainDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

function todayString() {
  const t = new Date();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${t.getFullYear()}-${m}-${d}`;
}

// The seeker's view of a request. The donor's phone is revealed ONLY after they accept.
const SEEKER_SELECT = `
  SELECT r.id, r.patient_name, r.blood_group, r.units_needed, r.hospital_name,
         r.district, r.city,
         DATE_FORMAT(r.required_date, '%Y-%m-%d') AS required_date,
         r.additional_message, r.status,
         du.full_name AS donor_name,
         dp.city      AS donor_city,
         dp.district  AS donor_district,
         CASE WHEN r.status = 'accepted' THEN du.phone END AS donor_phone
  FROM blood_requests r
  LEFT JOIN users du ON du.id = r.donor_id
  LEFT JOIN donor_profiles dp ON dp.user_id = r.donor_id`;

// The donor's view of a request. The seeker's phone is revealed ONLY after acceptance.
const DONOR_SELECT = `
  SELECT r.id, r.patient_name, r.blood_group, r.units_needed, r.hospital_name,
         r.district, r.city,
         DATE_FORMAT(r.required_date, '%Y-%m-%d') AS required_date,
         r.additional_message, r.status,
         su.full_name AS seeker_name,
         CASE WHEN r.status = 'accepted' THEN r.contact_number END AS contact_number
  FROM blood_requests r
  JOIN users su ON su.id = r.seeker_id`;

// POST /api/blood-requests   (create a request; donor_id is optional)
router.post("/", authMiddleware, async (req, res) => {
  try {
    const b = req.body;

    const patientName = text(b.patient_name);
    const hospital = text(b.hospital_name);
    const district = text(b.district);
    const city = text(b.city);
    const contact = text(b.contact_number);
    const requiredDate = b.required_date;
    const message = text(b.additional_message).slice(0, 500);
    const units = Number(b.units_needed);
    const hasDonor = b.donor_id !== undefined && b.donor_id !== null && b.donor_id !== "";

    if (!patientName || !hospital || !district || !city) {
      return fail(res, 400, "Please fill in all required fields.");
    }
    if (!isPhone(contact)) return fail(res, 400, "Enter a valid contact number.");
    if (!Number.isInteger(units) || units < 1 || units > 10) {
      return fail(res, 400, "Units needed must be between 1 and 10.");
    }
    if (!isPlainDate(requiredDate)) return fail(res, 400, "Invalid required date.");
    if (requiredDate < todayString()) return fail(res, 400, "The required date can't be in the past.");

    let bloodGroup = text(b.blood_group);
    let donorId = null;
    let status = "open";

    if (hasDonor) {
      donorId = Number(b.donor_id);
      if (!Number.isInteger(donorId)) return fail(res, 400, "Invalid donor.");
      if (donorId === req.user.id) return fail(res, 400, "You can't request yourself.");

      const [donors] = await pool.query(
        "SELECT blood_group, is_available FROM donor_profiles WHERE user_id = ?",
        [donorId]
      );
      if (!donors.length) return fail(res, 404, "Donor not found.");
      if (!donors[0].is_available) return fail(res, 400, "This donor is not available right now.");
      if (bloodGroup && bloodGroup !== donors[0].blood_group) {
        return fail(res, 400, "This donor's blood group doesn't match the request.");
      }

      bloodGroup = donors[0].blood_group; // always taken from the donor, so it always matches

      const [existing] = await pool.query(
        "SELECT id FROM blood_requests WHERE seeker_id = ? AND donor_id = ? AND status = 'pending'",
        [req.user.id, donorId]
      );
      if (existing.length) return fail(res, 409, "You already have a pending request to this donor.");

      status = "pending";
    }

    if (!BLOOD_GROUPS.includes(bloodGroup)) return fail(res, 400, "Choose a valid blood group.");

    const [result] = await pool.query(
      `INSERT INTO blood_requests
         (seeker_id, donor_id, patient_name, blood_group, units_needed, hospital_name,
          district, city, contact_number, required_date, additional_message, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id, donorId, patientName, bloodGroup, units, hospital,
        district, city, contact, requiredDate, message || null, status,
      ]
    );

    const [rows] = await pool.query(`${SEEKER_SELECT} WHERE r.id = ?`, [result.insertId]);
    res.status(201).json({
      success: true,
      message: hasDonor ? "Request sent to the donor." : "Blood request created.",
      request: rows[0],
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to create request.");
  }
});

// GET /api/blood-requests/mine   (requests I created)
router.get("/mine", authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${SEEKER_SELECT} WHERE r.seeker_id = ? ORDER BY r.created_at DESC, r.id DESC`,
      [req.user.id]
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load requests.");
  }
});

// GET /api/blood-requests/incoming   (donor: requests sent directly to me)
router.get("/incoming", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${DONOR_SELECT} WHERE r.donor_id = ? ORDER BY r.created_at DESC, r.id DESC`,
      [req.user.id]
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load requests.");
  }
});

// GET /api/blood-requests/open   (donor: open requests that match MY blood group)
router.get("/open", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${DONOR_SELECT}
       JOIN donor_profiles me ON me.user_id = ?
       WHERE r.status = 'open'
         AND r.blood_group = me.blood_group
         AND r.seeker_id <> me.user_id
         AND r.required_date >= CURDATE()
       ORDER BY (r.district = me.district) DESC, r.required_date ASC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load open requests.");
  }
});

// PATCH /api/blood-requests/:id/respond   body: { action: "accept" | "decline" }
router.patch("/:id/respond", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const action = req.body.action;
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid request.");
    if (action !== "accept" && action !== "decline") return fail(res, 400, "Action must be accept or decline.");

    const [rows] = await pool.query("SELECT * FROM blood_requests WHERE id = ?", [id]);
    const request = rows[0];
    if (!request) return fail(res, 404, "Request not found.");

    if (request.donor_id === req.user.id && request.status === "pending") {
      // A request sent directly to me
      const next = action === "accept" ? "accepted" : "declined";
      await pool.query("UPDATE blood_requests SET status = ? WHERE id = ? AND status = 'pending'", [next, id]);
    } else if (request.status === "open" && action === "accept") {
      // An open request: I can claim it if my blood group matches
      const [me] = await pool.query("SELECT blood_group FROM donor_profiles WHERE user_id = ?", [req.user.id]);
      if (!me.length || me[0].blood_group !== request.blood_group || request.seeker_id === req.user.id) {
        return fail(res, 403, "This request doesn't match you.");
      }
      const [claimed] = await pool.query(
        "UPDATE blood_requests SET donor_id = ?, status = 'accepted' WHERE id = ? AND status = 'open'",
        [req.user.id, id]
      );
      if (!claimed.affectedRows) return fail(res, 409, "Someone else already accepted this request.");
    } else {
      return fail(res, 400, "This request can't be answered right now.");
    }

    res.json({
      success: true,
      message: action === "accept" ? "Request accepted. Thank you!" : "Request declined.",
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to respond to the request.");
  }
});

// PATCH /api/blood-requests/:id/cancel   (seeker cancels their own open/pending request)
router.patch("/:id/cancel", authMiddleware, async (req, res) => {
  try {
    const [result] = await pool.query(
      `UPDATE blood_requests SET status = 'cancelled'
       WHERE id = ? AND seeker_id = ? AND status IN ('open', 'pending')`,
      [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return fail(res, 404, "Open request not found.");
    res.json({ success: true, message: "Request cancelled." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to cancel request.");
  }
});

export default router;
