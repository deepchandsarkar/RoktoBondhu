import express from "express";
import crypto from "crypto";
import pool from "../config/db.js";
import authMiddleware, { optionalAuth, requireRole } from "../middleware/authMiddleware.js";
import { sendEmergencyEmail, sendRequestEmail, sendAcceptedEmail, clientUrl } from "../utils/email.js";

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
         r.additional_message, r.status, r.is_emergency, r.created_at,
         COALESCE(su.full_name, r.requester_name) AS seeker_name,
         -- emergencies show the number right away so a donor can call at once
         CASE WHEN r.status = 'accepted' OR r.is_emergency = 1 THEN r.contact_number END AS contact_number
  FROM blood_requests r
  LEFT JOIN users su ON su.id = r.seeker_id`;

// Emails for a new request: the chosen donor, or (open request) available donors with the same blood group,
// same district first, at most 50. Never blocks or fails the request itself.
async function notifyDonors({ donorId, bloodGroup, district, seekerId, info }) {
  try {
    const [donors] = donorId
      ? await pool.query("SELECT email FROM users WHERE id = ? AND is_active = 1", [donorId])
      : await pool.query(
          `SELECT u.email FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
           WHERE dp.blood_group = ? AND dp.is_available = 1 AND u.is_active = 1 AND u.id <> ?
           ORDER BY (dp.district = ?) DESC LIMIT 50`,
          [bloodGroup, seekerId, district]
        );
    const link = `${clientUrl()}/donor-requests`;
    const results = await Promise.allSettled(donors.map((d) => sendRequestEmail(d.email, info, link, Boolean(donorId))));
    const failed = results.filter((x) => x.status === "rejected").length;
    if (failed) console.error(`Request alert: ${failed} of ${donors.length} email(s) failed`);
  } catch (err) {
    console.error("Request alert failed:", err.message);
  }
}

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
        "SELECT dp.blood_group, dp.is_available FROM donor_profiles dp JOIN users u ON u.id = dp.user_id WHERE dp.user_id = ? AND u.is_active = 1",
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

    // Email the donor(s) in the background so the seeker doesn't wait
    notifyDonors({
      donorId, bloodGroup, district, seekerId: req.user.id,
      info: { blood_group: bloodGroup, units_needed: units, hospital_name: hospital, city, district, required_date: requiredDate },
    });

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
         AND (su.id IS NULL OR su.is_active = 1)
         AND r.blood_group = me.blood_group
         AND (r.seeker_id IS NULL OR r.seeker_id <> me.user_id)
         AND (r.required_date >= CURDATE() OR (r.is_emergency = 1 AND r.created_at >= NOW() - INTERVAL 2 DAY))
       ORDER BY r.is_emergency DESC, (r.district = me.district) DESC, r.required_date ASC, r.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load open requests.");
  }
});

/* ================= Emergency: no account needed =================
   1. POST /emergency/donors  -> matching available donors, WITH phone numbers
   2. POST /emergency         -> send a request to one donor (donor_id) or to all matching donors
   3. GET  /track/:code       -> the seeker follows each request without logging in
   Donors see these in "Requests For Me" with the seeker's phone, and get an alert. */

// Per-IP limits so the open form can't be abused (phone numbers are shown here)
function makeLimiter(max, windowMs) {
  const hits = new Map();
  return (ip) => {
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return true;
    recent.push(now);
    hits.set(ip, recent);
    return false;
  };
}
const searchLimited = makeLimiter(20, 30 * 60 * 1000); // 20 searches / 30 min
const sendLimited = makeLimiter(15, 30 * 60 * 1000); // 15 requests / 30 min

const newCode = () => crypto.randomBytes(9).toString("base64url").slice(0, 12);

// Shared checks for the seeker's details
function readSeeker(b) {
  const s = {
    requester: text(b.requester_name).slice(0, 100),
    contact: text(b.contact_number),
    bloodGroup: text(b.blood_group),
    hospital: text(b.hospital_name).slice(0, 150),
    district: text(b.district).slice(0, 80),
    city: text(b.city).slice(0, 80),
    patientName: text(b.patient_name).slice(0, 100),
    message: text(b.additional_message).slice(0, 500),
    units: Number(b.units_needed || 1),
  };
  if (!s.requester || !s.hospital || !s.district || !s.city) return { error: "Please fill in all required fields." };
  if (!BLOOD_GROUPS.includes(s.bloodGroup)) return { error: "Choose the blood group needed." };
  if (!isPhone(s.contact)) return { error: "Enter a valid phone number so donors can call you." };
  if (!Number.isInteger(s.units) || s.units < 1 || s.units > 10) return { error: "Bags needed must be between 1 and 10." };
  return { s };
}

// POST /api/blood-requests/emergency/donors   -> matching donors with phone numbers
router.post("/emergency/donors", optionalAuth, async (req, res) => {
  try {
    const { error, s } = readSeeker(req.body);
    if (error) return fail(res, 400, error);
    if (searchLimited(req.ip)) return fail(res, 429, "Too many searches from this device. Please wait a few minutes.");

    const [rows] = await pool.query(
      `SELECT u.id AS user_id, u.full_name, u.phone, dp.blood_group, dp.district, dp.city,
              DATE_FORMAT(dp.last_donation_date, '%Y-%m-%d') AS last_donation_date,
              (dp.district = ?) AS same_district,
              (dp.city = ?) AS same_city
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE dp.blood_group = ? AND dp.is_available = 1 AND u.is_active = 1
         AND (? IS NULL OR u.id <> ?)
       ORDER BY same_district DESC, same_city DESC, u.full_name ASC
       LIMIT 50`,
      [s.district, s.city, s.bloodGroup, req.user?.id || null, req.user?.id || null]
    );

    res.json({
      success: true,
      donors: rows.map((d) => ({ ...d, same_district: Boolean(d.same_district), same_city: Boolean(d.same_city) })),
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not load donors. Please try again.");
  }
});

// POST /api/blood-requests/emergency   body: seeker details + optional donor_id
//   donor_id given -> request goes to that donor ("Sent to me" on their side)
//   no donor_id    -> open request every matching donor sees
router.post("/emergency", optionalAuth, async (req, res) => {
  try {
    const { error, s } = readSeeker(req.body);
    if (error) return fail(res, 400, error);

    const donorId = req.body.donor_id ? Number(req.body.donor_id) : null;
    if (donorId !== null && !Number.isInteger(donorId)) return fail(res, 400, "Invalid donor.");
    if (sendLimited(req.ip)) return fail(res, 429, "Too many requests from this device. Please wait a few minutes.");

    // Who gets alerted
    const [donors] = await pool.query(
      `SELECT u.id, u.email, u.full_name FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
       WHERE dp.blood_group = ? AND dp.is_available = 1 AND u.is_active = 1
         AND (? IS NULL OR u.id = ?)
         AND (? IS NULL OR u.id <> ?)
       ORDER BY (dp.district = ?) DESC
       LIMIT 200`,
      [s.bloodGroup, donorId, donorId, req.user?.id || null, req.user?.id || null, s.district]
    );
    if (donorId && !donors.length) return fail(res, 400, "This donor is not available any more. Try another one.");

    const code = newCode();
    const [result] = await pool.query(
      `INSERT INTO blood_requests
         (seeker_id, donor_id, patient_name, blood_group, units_needed, hospital_name, district, city,
          contact_number, required_date, additional_message, status, is_emergency, requester_name, tracking_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, 1, ?, ?)`,
      [req.user?.id || null, donorId, s.patientName || s.requester, s.bloodGroup, s.units, s.hospital,
       s.district, s.city, s.contact, s.message || null, donorId ? "pending" : "open", s.requester, code]
    );

    // Email in the background so the seeker doesn't wait
    const link = `${clientUrl()}/donor-requests`;
    const info = { blood_group: s.bloodGroup, units_needed: s.units, hospital_name: s.hospital, city: s.city,
                   district: s.district, contact_number: s.contact, requester_name: s.requester };
    Promise.allSettled(donors.map((d) => sendEmergencyEmail(d.email, info, link))).then((r) => {
      const failed = r.filter((x) => x.status === "rejected").length;
      if (failed) console.error(`Emergency #${result.insertId}: ${failed} alert email(s) failed`);
    });

    res.status(201).json({
      success: true,
      message: donorId
        ? `Request sent to ${donors[0].full_name}.`
        : `Request sent to all ${donors.length} matching donor(s).`,
      tracking_code: code,
      notified: donors.length,
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not send the request. Please try again.");
  }
});

// GET /api/blood-requests/track/:code   (seeker follows a request; no login)
router.get("/track/:code", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.id, r.patient_name, r.requester_name, r.blood_group, r.units_needed, r.hospital_name,
              r.district, r.city, r.status, r.created_at, r.donor_id,
              du.full_name AS donor_name,
              du.phone AS donor_phone,
              (SELECT COUNT(*) FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
                WHERE dp.blood_group = r.blood_group AND dp.is_available = 1 AND u.is_active = 1) AS matching_donors
       FROM blood_requests r
       LEFT JOIN users du ON du.id = r.donor_id
       WHERE r.tracking_code = ?`,
      [text(req.params.code)]
    );
    if (!rows.length) return fail(res, 404, "Request not found. Check the link.");
    res.json({ success: true, request: { ...rows[0], matching_donors: Number(rows[0].matching_donors) } });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load the request.");
  }
});

// PATCH /api/blood-requests/track/:code/cancel   (seeker: "we found blood")
router.patch("/track/:code/cancel", async (req, res) => {
  try {
    const [result] = await pool.query(
      "UPDATE blood_requests SET status = 'cancelled' WHERE tracking_code = ? AND status IN ('open','pending')",
      [text(req.params.code)]
    );
    if (!result.affectedRows) return fail(res, 400, "This request is no longer open.");
    res.json({ success: true, message: "Request closed. We hope the patient is okay." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to close the request.");
  }
});

// GET /api/blood-requests/emergency/alerts   (donor: emergencies sent to me or open for my group)
// The site checks this every 30 s to pop up an alert.
router.get("/emergency/alerts", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.id, r.blood_group, r.units_needed, r.hospital_name, r.city, r.district,
              r.requester_name, r.contact_number, (r.donor_id = me.user_id) AS direct
       FROM blood_requests r
       JOIN donor_profiles me ON me.user_id = ?
       WHERE r.is_emergency = 1
         AND r.created_at >= NOW() - INTERVAL 2 DAY
         AND (
           (r.status = 'pending' AND r.donor_id = me.user_id)
           OR (r.status = 'open' AND r.donor_id IS NULL AND r.blood_group = me.blood_group
               AND me.is_available = 1 AND (r.seeker_id IS NULL OR r.seeker_id <> me.user_id))
         )
       ORDER BY r.id DESC`,
      [req.user.id]
    );
    res.json({
      success: true,
      count: rows.length,
      latest: rows[0] ? { ...rows[0], direct: Boolean(rows[0].direct) } : null,
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to check alerts.");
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
      if (!me.length || me[0].blood_group !== request.blood_group || (request.seeker_id && request.seeker_id === req.user.id)) {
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

    if (action === "accept" && request.seeker_id) {
      pool
        .query(
          `SELECT su.email, su.full_name AS seeker_name, du.full_name AS donor_name
           FROM users su, users du WHERE su.id = ? AND du.id = ?`,
          [request.seeker_id, req.user.id]
        )
        .then(([r]) => {
          if (r[0]) return sendAcceptedEmail(r[0].email, r[0].seeker_name, r[0].donor_name, request, `${clientUrl()}/my-requests`);
        })
        .catch((err) => console.error("Accepted email failed:", err.message));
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
