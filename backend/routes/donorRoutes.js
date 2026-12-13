import express from "express";
import pool from "../config/db.js";
import authMiddleware, { requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const isPlainDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

function todayString() {
  const t = new Date();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${t.getFullYear()}-${m}-${d}`;
}

// What anyone may see about a donor: no phone, no email, no address
const PUBLIC_SELECT = `
  SELECT u.id AS user_id, u.full_name, dp.blood_group, dp.district, dp.city,
         DATE_FORMAT(dp.last_donation_date, '%Y-%m-%d') AS last_donation_date,
         dp.is_available
  FROM donor_profiles dp
  JOIN users u ON u.id = dp.user_id`;

// What the donor sees about themselves
const OWN_SELECT = `
  SELECT u.id AS user_id, u.full_name, u.email, u.phone,
         dp.blood_group, dp.district, dp.city, dp.address,
         DATE_FORMAT(dp.last_donation_date, '%Y-%m-%d') AS last_donation_date,
         dp.is_available
  FROM donor_profiles dp
  JOIN users u ON u.id = dp.user_id`;

// GET /api/donors?blood_group=A+&location=Sylhet   (public search)
router.get("/", async (req, res) => {
  try {
    const bloodGroup = text(req.query.blood_group);
    const location = text(req.query.location);

    const where = ["u.is_active = 1 AND u.email_verified = 1"]; // blocked accounts never show up
    const params = [];

    if (bloodGroup) {
      if (!BLOOD_GROUPS.includes(bloodGroup)) return fail(res, 400, "Invalid blood group.");
      where.push("dp.blood_group = ?");
      params.push(bloodGroup);
    }

    if (location) {
      // "Mirpur, Dhaka" -> matches a city OR district containing any of the words
      const words = location.split(/[,\s]+/).filter(Boolean).slice(0, 4);
      const parts = words.map(() => "(dp.city LIKE ? OR dp.district LIKE ?)");
      where.push(`(${parts.join(" OR ")})`);
      words.forEach((w) => params.push(`%${w}%`, `%${w}%`));
    }

    const [rows] = await pool.query(
      `${PUBLIC_SELECT}
       WHERE ${where.join(" AND ")}
       ORDER BY dp.is_available DESC, u.full_name ASC
       LIMIT 100`,
      params
    );

    res.json({ success: true, donors: rows.map((d) => ({ ...d, is_available: Boolean(d.is_available) })) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to search donors.");
  }
});

// GET /api/donors/profile   (the logged-in donor's own profile)
// NOTE: this must stay ABOVE "/:userId", or "profile" would be read as an id.
router.get("/profile", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    const [rows] = await pool.query(`${OWN_SELECT} WHERE u.id = ?`, [req.user.id]);
    if (!rows.length) return fail(res, 404, "Profile not found.");
    res.json({ success: true, profile: { ...rows[0], is_available: Boolean(rows[0].is_available) } });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load profile.");
  }
});

// PUT /api/donors/profile
router.put("/profile", authMiddleware, requireRole("donor"), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const b = req.body;
    const fullName = text(b.full_name);
    const phone = text(b.phone);
    const bloodGroup = text(b.blood_group);
    const district = text(b.district);
    const city = text(b.city);
    const address = text(b.address) || null;

    if (!fullName) return fail(res, 400, "Please enter your full name.");
    if (!isPhone(phone)) return fail(res, 400, "Please enter a valid phone number.");
    if (!BLOOD_GROUPS.includes(bloodGroup)) return fail(res, 400, "Choose a valid blood group.");
    if (!district || !city) return fail(res, 400, "Please enter your district and city.");

    // Keep the date as plain text. Never pass it through new Date().
    let lastDonation = null;
    if (b.last_donation_date) {
      lastDonation = text(b.last_donation_date).slice(0, 10);
      if (!isPlainDate(lastDonation)) return fail(res, 400, "Invalid last donation date.");
      if (lastDonation > todayString()) return fail(res, 400, "Last donation date can't be in the future.");
    }

    await conn.beginTransaction();
    await conn.query("UPDATE users SET full_name = ?, phone = ? WHERE id = ?", [fullName, phone, req.user.id]);
    await conn.query(
      `UPDATE donor_profiles
       SET blood_group = ?, district = ?, city = ?, address = ?, last_donation_date = ?
       WHERE user_id = ?`,
      [bloodGroup, district, city, address, lastDonation, req.user.id]
    );
    await conn.commit();

    const [rows] = await pool.query(`${OWN_SELECT} WHERE u.id = ?`, [req.user.id]);
    res.json({
      success: true,
      message: "Profile updated successfully!",
      profile: { ...rows[0], is_available: Boolean(rows[0].is_available) },
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    fail(res, 500, "Failed to update profile.");
  } finally {
    conn.release();
  }
});

// PATCH /api/donors/profile/availability   body: { is_available: true|false }
router.patch("/profile/availability", authMiddleware, requireRole("donor"), async (req, res) => {
  try {
    if (typeof req.body.is_available !== "boolean") return fail(res, 400, "is_available must be true or false.");

    await pool.query("UPDATE donor_profiles SET is_available = ? WHERE user_id = ?", [
      req.body.is_available ? 1 : 0,
      req.user.id,
    ]);
    res.json({ success: true, message: "Availability updated successfully!" });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to update availability.");
  }
});

// GET /api/donors/:userId   (public details of one donor)
router.get("/:userId", async (req, res) => {
  try {
    const id = Number(req.params.userId);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid donor.");

    const [rows] = await pool.query(`${PUBLIC_SELECT} WHERE u.id = ? AND u.is_active = 1 AND u.email_verified = 1`, [id]);
    if (!rows.length) return fail(res, 404, "Donor not found.");

    res.json({ success: true, donor: { ...rows[0], is_available: Boolean(rows[0].is_available) } });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load donor.");
  }
});

export default router;
