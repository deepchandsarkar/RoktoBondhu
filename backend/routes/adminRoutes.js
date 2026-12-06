import express from "express";
import pool from "../config/db.js";
import authMiddleware, { requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

const text = (v) => (typeof v === "string" ? v.trim() : "");
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Every admin route needs an admin token (admins log in on the normal /login page)
router.use(authMiddleware, requireAdmin);

// GET /api/admin/stats
router.get("/stats", async (req, res) => {
  try {
    const [[users]] = await pool.query(`
      SELECT COUNT(*) AS total,
             SUM(role = 'donor')  AS donors,
             SUM(role = 'seeker') AS seekers,
             SUM(is_active = 0)   AS blocked
      FROM users WHERE role <> 'admin'`);
    const [[donors]] = await pool.query("SELECT SUM(is_available = 1) AS available FROM donor_profiles");
    const [[requests]] = await pool.query(`
      SELECT COUNT(*) AS total,
             SUM(status IN ('open','pending')) AS active,
             SUM(status = 'accepted') AS accepted
      FROM blood_requests`);
    const [[events]] = await pool.query(`
      SELECT COUNT(*) AS total,
             SUM(status = 'upcoming' AND event_date >= CURDATE()) AS upcoming,
             (SELECT COUNT(*) FROM event_registrations) AS registrations
      FROM events`);
    const [groups] = await pool.query(
      "SELECT blood_group, COUNT(*) AS count FROM donor_profiles GROUP BY blood_group ORDER BY blood_group"
    );
    const [recentUsers] = await pool.query(
      "SELECT id, full_name, email, role, created_at FROM users WHERE role <> 'admin' ORDER BY created_at DESC, id DESC LIMIT 5"
    );

    const n = (v) => Number(v || 0);
    res.json({
      success: true,
      stats: {
        users: { total: n(users.total), donors: n(users.donors), seekers: n(users.seekers), blocked: n(users.blocked) },
        donors: { available: n(donors.available) },
        requests: { total: n(requests.total), active: n(requests.active), accepted: n(requests.accepted) },
        events: { total: n(events.total), upcoming: n(events.upcoming), registrations: n(events.registrations) },
        blood_groups: groups.map((g) => ({ blood_group: g.blood_group, count: n(g.count) })),
        recent_users: recentUsers,
      },
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load stats.");
  }
});

// GET /api/admin/users?q=&role=donor|seeker|admin&status=active|blocked
router.get("/users", async (req, res) => {
  try {
    const q = text(req.query.q);
    const role = text(req.query.role);
    const status = text(req.query.status);

    const where = [];
    const params = [];
    if (q) {
      where.push("(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (["donor", "seeker", "admin"].includes(role)) {
      where.push("u.role = ?");
      params.push(role);
    }
    if (status === "active") where.push("u.is_active = 1");
    if (status === "blocked") where.push("u.is_active = 0");

    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
              dp.blood_group, dp.district, dp.city, dp.is_available,
              (SELECT COUNT(*) FROM blood_requests r WHERE r.seeker_id = u.id) AS request_count
       FROM users u
       LEFT JOIN donor_profiles dp ON dp.user_id = u.id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT 500`,
      params
    );
    res.json({
      success: true,
      users: rows.map((u) => ({
        ...u,
        is_active: Boolean(u.is_active),
        is_available: u.is_available === null ? null : Boolean(u.is_available),
        request_count: Number(u.request_count),
      })),
    });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load users.");
  }
});

// PATCH /api/admin/users/:id   body: { is_active?: boolean }
router.patch("/users/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid user.");
    if (id === req.user.id) return fail(res, 400, "You can't change your own admin account here.");
    if (typeof req.body.is_active !== "boolean") return fail(res, 400, "is_active must be true or false.");

    const [result] = await pool.query("UPDATE users SET is_active = ? WHERE id = ?", [req.body.is_active ? 1 : 0, id]);
    if (!result.affectedRows) return fail(res, 404, "User not found.");
    res.json({ success: true, message: req.body.is_active ? "User unblocked." : "User blocked." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to update user.");
  }
});

// DELETE /api/admin/users/:id   (removes the account; their requests go with it)
router.delete("/users/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid user.");
    if (id === req.user.id) return fail(res, 400, "You can't delete your own admin account.");

    const [rows] = await pool.query("SELECT role FROM users WHERE id = ?", [id]);
    if (!rows.length) return fail(res, 404, "User not found.");
    if (rows[0].role === "admin") return fail(res, 403, "Admin accounts can't be deleted from the panel.");

    await pool.query("DELETE FROM users WHERE id = ?", [id]);
    res.json({ success: true, message: "User deleted." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to delete user.");
  }
});

// GET /api/admin/requests?status=
router.get("/requests", async (req, res) => {
  try {
    const status = text(req.query.status);
    const params = [];
    let where = "";
    if (["open", "pending", "accepted", "declined", "cancelled"].includes(status)) {
      where = "WHERE r.status = ?";
      params.push(status);
    }
    const [rows] = await pool.query(
      `SELECT r.id, r.patient_name, r.blood_group, r.units_needed, r.hospital_name, r.district, r.city,
              r.contact_number, DATE_FORMAT(r.required_date, '%Y-%m-%d') AS required_date,
              r.status, r.created_at,
              COALESCE(su.full_name, r.requester_name) AS seeker_name,
              su.email AS seeker_email, r.is_emergency,
              du.full_name AS donor_name
       FROM blood_requests r
       LEFT JOIN users su ON su.id = r.seeker_id
       LEFT JOIN users du ON du.id = r.donor_id
       ${where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 500`,
      params
    );
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load requests.");
  }
});

// DELETE /api/admin/requests/:id   (remove spam / fake requests)
router.delete("/requests/:id", async (req, res) => {
  try {
    const [result] = await pool.query("DELETE FROM blood_requests WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return fail(res, 404, "Request not found.");
    res.json({ success: true, message: "Request deleted." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to delete request.");
  }
});

export default router;
