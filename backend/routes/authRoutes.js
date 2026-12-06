import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import pool from "../config/db.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { sendResetEmail } from "../utils/email.js";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

export const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });

export const publicUser = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, role: u.role });

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const b = req.body;
    const fullName = text(b.full_name);
    const email = text(b.email).toLowerCase();
    const phone = text(b.phone);
    const password = typeof b.password === "string" ? b.password : "";
    const role = b.role === "donor" ? "donor" : "seeker";

    if (!fullName) return fail(res, 400, "Please enter your full name.");
    if (!isEmail(email)) return fail(res, 400, "Please enter a valid email.");
    if (!isPhone(phone)) return fail(res, 400, "Please enter a valid phone number.");
    if (password.length < 6) return fail(res, 400, "Password must be at least 6 characters.");

    const bloodGroup = text(b.blood_group);
    const district = text(b.district);
    const city = text(b.city);

    if (role === "donor") {
      if (!BLOOD_GROUPS.includes(bloodGroup)) return fail(res, 400, "Choose your blood group.");
      if (!district || !city) return fail(res, 400, "Please enter your district and city.");
    }

    const [existing] = await conn.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length) return fail(res, 409, "An account with this email already exists.");

    const hash = await bcrypt.hash(password, 10);

    await conn.beginTransaction();

    const [result] = await conn.query(
      "INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)",
      [fullName, email, phone, hash, role]
    );

    if (role === "donor") {
      await conn.query(
        "INSERT INTO donor_profiles (user_id, blood_group, district, city) VALUES (?, ?, ?, ?)",
        [result.insertId, bloodGroup, district, city]
      );
    }

    await conn.commit();

    const user = { id: result.insertId, full_name: fullName, email, role };
    res.status(201).json({
      success: true,
      message: "Account created successfully!",
      token: signToken(user),
      user,
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") return fail(res, 409, "An account with this email already exists.");
    console.error(err);
    fail(res, 500, "Registration failed.");
  } finally {
    conn.release();
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const email = text(req.body.email).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) return fail(res, 400, "Enter your email and password.");

    const [rows] = await pool.query(
      "SELECT id, full_name, email, role, is_active, password_hash FROM users WHERE email = ?",
      [email]
    );

    const user = rows[0];
    const ok = user && (await bcrypt.compare(password, user.password_hash));
    if (!ok) return fail(res, 401, "Incorrect email or password.");
    if (!user.is_active) return fail(res, 403, "Your account has been blocked by an admin.");

    res.json({ success: true, message: "Logged in.", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Login failed.");
  }
});

// GET /api/auth/me
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, full_name, email, phone, role FROM users WHERE id = ?",
      [req.user.id]
    );
    if (!rows.length) return fail(res, 404, "Account not found.");
    res.json({ success: true, user: rows[0] });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Failed to load account.");
  }
});

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  try {
    const email = text(req.body.email).toLowerCase();
    if (!isEmail(email)) return fail(res, 400, "Please enter a valid email.");

    const [rows] = await pool.query("SELECT id, email FROM users WHERE email = ?", [email]);

    if (rows.length) {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

      await pool.query("DELETE FROM password_resets WHERE user_id = ?", [rows[0].id]);
      await pool.query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))`,
        [rows[0].id, tokenHash]
      );

      const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
      await sendResetEmail(rows[0].email, `${clientUrl}/reset-password/${token}`);
    }

    // Same answer whether or not the email exists (so nobody can probe for accounts)
    res.json({ success: true, message: "If that email is registered, a reset link has been sent." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not send the reset email.");
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const token = text(req.body.token);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!token) return fail(res, 400, "Invalid reset link.");
    if (password.length < 6) return fail(res, 400, "Password must be at least 6 characters.");

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) return fail(res, 400, "This reset link is invalid or has expired.");

    const hash = await bcrypt.hash(password, 10);
    await pool.query("UPDATE users SET password_hash = ? WHERE id = ?", [hash, rows[0].user_id]);
    await pool.query("DELETE FROM password_resets WHERE user_id = ?", [rows[0].user_id]);

    res.json({ success: true, message: "Password updated. You can log in now." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not reset the password.");
  }
});

export default router;
