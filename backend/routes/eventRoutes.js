import express from "express";
import pool from "../config/db.js";
import authMiddleware, { optionalAuth, requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

export const EVENT_TYPES = ["medical_checkup", "blood_grouping", "donation_camp", "awareness", "other"];
const STATUSES = ["upcoming", "cancelled", "completed"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isPlainDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Every event query returns the same shape. "?" #1 = current user id (or 0 for guests).
const EVENT_SELECT = `
  SELECT e.id, e.title, e.type, e.description, e.venue, e.district, e.city,
         DATE_FORMAT(e.event_date, '%Y-%m-%d') AS event_date,
         TIME_FORMAT(e.start_time, '%H:%i') AS start_time,
         TIME_FORMAT(e.end_time, '%H:%i')   AS end_time,
         e.capacity, e.image_url, e.contact, e.status, e.created_at, e.updated_at,
         (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) AS registered_count,
         EXISTS(SELECT 1 FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ?) AS is_registered
  FROM events e`;

const shape = (e) => ({
  ...e,
  registered_count: Number(e.registered_count),
  is_registered: Boolean(e.is_registered),
});

// Validates the admin's create/update body. Returns { error } or { values }.
function readEventBody(b) {
  const title = text(b.title);
  const type = text(b.type) || "other";
  const description = text(b.description);
  const venue = text(b.venue);
  const district = text(b.district);
  const city = text(b.city);
  const eventDate = text(b.event_date);
  const startTime = text(b.start_time) || null;
  const endTime = text(b.end_time) || null;
  const imageUrl = text(b.image_url) || null;
  const contact = text(b.contact) || null;
  const status = text(b.status) || "upcoming";
  const capacity = b.capacity === "" || b.capacity === null || b.capacity === undefined ? null : Number(b.capacity);

  if (!title || !description || !venue || !district || !city) return { error: "Please fill in all required fields." };
  if (title.length > 150) return { error: "Title is too long (max 150 characters)." };
  if (!EVENT_TYPES.includes(type)) return { error: "Choose a valid event type." };
  if (!STATUSES.includes(status)) return { error: "Choose a valid status." };
  if (!isPlainDate(eventDate)) return { error: "Choose a valid event date." };
  if (startTime && !isTime(startTime)) return { error: "Invalid start time." };
  if (endTime && !isTime(endTime)) return { error: "Invalid end time." };
  if (startTime && endTime && endTime <= startTime) return { error: "End time must be after start time." };
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000)) {
    return { error: "Capacity must be a whole number, or empty for no limit." };
  }
  if (imageUrl && !/^https?:\/\/\S+$/i.test(imageUrl) && !imageUrl.startsWith("/")) {
    return { error: "Image must be a link starting with http(s):// or a /path." };
  }

  return {
    values: [title, type, description, venue, district, city, eventDate, startTime, endTime, capacity, imageUrl, contact, status],
  };
}

// GET /api/events?type=medical_checkup&when=upcoming|past|all   (public)
router.get("/", optionalAuth, async (req, res) => {
  try {
    const type = text(req.query.type);
    const when = text(req.query.when) || "upcoming";
    const limit = Math.min(Number(req.query.limit) || 100, 200);

    const where = [];
    const params = [req.user?.id || 0];

    if (type) {
      if (!EVENT_TYPES.includes(type)) return fail(res, 400, "Invalid event type.");
      where.push("e.type = ?");
      params.push(type);
    }
    if (when === "upcoming") where.push("e.event_date >= CURDATE() AND e.status <> 'completed'");
    else if (when === "past") where.push("(e.event_date < CURDATE() OR e.status = 'completed')");
    else if (when !== "all") return fail(res, 400, "Invalid filter.");

    const order = when === "past" ? "e.event_date DESC" : "e.event_date ASC, e.start_time ASC";

    const [rows] = await pool.query(
      `${EVENT_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT ${limit}`,
      params
    );
    res.json({ success: true, events: rows.map(shape) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load events.");
  }
});

// GET /api/events/mine   (events I registered for)  -- must stay above "/:id"
router.get("/mine", authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${EVENT_SELECT} JOIN event_registrations mine ON mine.event_id = e.id AND mine.user_id = ?
       ORDER BY (e.event_date >= CURDATE()) DESC, e.event_date ASC`,
      [req.user.id, req.user.id]
    );
    res.json({ success: true, events: rows.map(shape) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load your events.");
  }
});

// GET /api/events/:id   (public)
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid event.");
    const [rows] = await pool.query(`${EVENT_SELECT} WHERE e.id = ?`, [req.user?.id || 0, id]);
    if (!rows.length) return fail(res, 404, "Event not found.");
    res.json({ success: true, event: shape(rows[0]) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load event.");
  }
});

// POST /api/events/:id/register   (any logged-in user signs up to attend)
router.post("/:id/register", authMiddleware, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 400, "Invalid event.");

    await conn.beginTransaction();
    // Lock the event row so two people can't take the last seat at the same time
    const [rows] = await conn.query(
      "SELECT id, capacity, status, event_date < CURDATE() AS is_past FROM events WHERE id = ? FOR UPDATE",
      [id]
    );
    const ev = rows[0];
    if (!ev) { await conn.rollback(); return fail(res, 404, "Event not found."); }
    if (ev.status !== "upcoming" || ev.is_past) { await conn.rollback(); return fail(res, 400, "Registration is closed for this event."); }

    if (ev.capacity) {
      const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM event_registrations WHERE event_id = ?", [id]);
      if (n >= ev.capacity) { await conn.rollback(); return fail(res, 409, "Sorry, this event is full."); }
    }

    await conn.query("INSERT IGNORE INTO event_registrations (event_id, user_id) VALUES (?, ?)", [id, req.user.id]);
    await conn.commit();
    res.json({ success: true, message: "You're registered. See you there!" });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    fail(res, 500, "Could not register for the event.");
  } finally {
    conn.release();
  }
});

// DELETE /api/events/:id/register   (cancel my registration)
router.delete("/:id/register", authMiddleware, async (req, res) => {
  try {
    await pool.query("DELETE FROM event_registrations WHERE event_id = ? AND user_id = ?", [req.params.id, req.user.id]);
    res.json({ success: true, message: "Registration cancelled." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not cancel the registration.");
  }
});

/* ---------------- Admin only ---------------- */

// GET /api/events/:id/registrations   (who signed up)
router.get("/:id/registrations", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, er.created_at
       FROM event_registrations er JOIN users u ON u.id = er.user_id
       WHERE er.event_id = ? ORDER BY er.created_at ASC`,
      [req.params.id]
    );
    res.json({ success: true, registrations: rows });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load registrations.");
  }
});

// POST /api/events   (launch a new event)
router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { error, values } = readEventBody(req.body);
    if (error) return fail(res, 400, error);

    const [result] = await pool.query(
      `INSERT INTO events (title, type, description, venue, district, city, event_date,
                           start_time, end_time, capacity, image_url, contact, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...values, req.user.id]
    );
    const [rows] = await pool.query(`${EVENT_SELECT} WHERE e.id = ?`, [req.user.id, result.insertId]);
    res.status(201).json({ success: true, message: "Event published.", event: shape(rows[0]) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to create event.");
  }
});

// PUT /api/events/:id   (edit everything)
router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { error, values } = readEventBody(req.body);
    if (error) return fail(res, 400, error);

    const [result] = await pool.query(
      `UPDATE events SET title = ?, type = ?, description = ?, venue = ?, district = ?, city = ?,
              event_date = ?, start_time = ?, end_time = ?, capacity = ?, image_url = ?, contact = ?, status = ?
       WHERE id = ?`,
      [...values, id]
    );
    if (!result.affectedRows) return fail(res, 404, "Event not found.");
    const [rows] = await pool.query(`${EVENT_SELECT} WHERE e.id = ?`, [req.user.id, id]);
    res.json({ success: true, message: "Event updated.", event: shape(rows[0]) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to update event.");
  }
});

// PATCH /api/events/:id/status   body: { status: "upcoming" | "cancelled" | "completed" }
router.patch("/:id/status", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const status = text(req.body.status);
    if (!STATUSES.includes(status)) return fail(res, 400, "Invalid status.");
    const [result] = await pool.query("UPDATE events SET status = ? WHERE id = ?", [status, req.params.id]);
    if (!result.affectedRows) return fail(res, 404, "Event not found.");
    res.json({ success: true, message: `Event marked as ${status}.` });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to update status.");
  }
});

// DELETE /api/events/:id
router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query("DELETE FROM events WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return fail(res, 404, "Event not found.");
    res.json({ success: true, message: "Event deleted." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to delete event.");
  }
});

export default router;
