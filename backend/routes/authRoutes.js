import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import pool from "../config/db.js";
import authMiddleware from "../middleware/authMiddleware.js";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Brakes against password guessing (per IP).
// Limits are generous on purpose: on mobile networks many real users share one public IP.
const limiter = (windowMinutes, max, message, extra = {}) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => fail(res, 429, message),
    ...extra,
  });
// Only FAILED logins count, so normal users are never slowed down
const loginLimiter = limiter(15, 30, "Too many failed logins. Please wait a few minutes and try again.", { skipSuccessfulRequests: true });
const registerLimiter = limiter(60, 30, "Too many sign-ups from this network. Please try again later.");

const MIN_PASSWORD = 8;

export const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });

export const publicUser = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, role: u.role });

// POST /api/auth/register
router.post("/register", registerLimiter, async (req, res) => {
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
    if (password.length < MIN_PASSWORD) return fail(res, 400, `Password must be at least ${MIN_PASSWORD} characters.`);

    const bloodGroup = text(b.blood_group);
    const district = text(b.district);
    const city = text(b.city);

    if (role === "donor") {
      if (!BLOOD_GROUPS.includes(bloodGroup)) return fail(res, 400, "Choose your blood group.");
      if (!district || !city) return fail(res, 400, "Please enter your district and city.");
    }

    const [existing] = await conn.query("SELECT id, email_verified FROM users WHERE email = ?", [email]);
    if (existing.length && !existing[0].email_verified) {
      return res.status(409).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        email,
        message: "This email already signed up but is not verified yet. Verify it with Google to finish.",
      });
    }
    if (existing.length) return fail(res, 409, "An account with this email already exists.");

    const hash = await bcrypt.hash(password, 10);

    await conn.beginTransaction();

    const [result] = await conn.query(
      "INSERT INTO users (full_name, email, phone, password_hash, role, email_verified) VALUES (?, ?, ?, ?, ?, 0)",
      [fullName, email, phone, hash, role]
    );

    if (role === "donor") {
      await conn.query(
        "INSERT INTO donor_profiles (user_id, blood_group, district, city) VALUES (?, ?, ?, ?)",
        [result.insertId, bloodGroup, district, city]
      );
    }

    await conn.commit();

    // Account exists but is not usable until the email is verified with Google
    // (the frontend shows a "Verify with Google" step right after this).
    res.status(201).json({
      success: true,
      needs_verification: true,
      email,
      message: "Account created. Verify your email with Google to finish.",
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
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const email = text(req.body.email).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) return fail(res, 400, "Enter your email and password.");

    const [rows] = await pool.query(
      "SELECT id, full_name, email, role, is_active, email_verified, password_hash FROM users WHERE email = ?",
      [email]
    );

    const user = rows[0];
    const ok = user && (await bcrypt.compare(password, user.password_hash));
    if (!ok) return fail(res, 401, "Incorrect email or password.");
    if (!user.is_active) return fail(res, 403, "Your account has been blocked by an admin.");
    if (!user.email_verified) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        email: user.email,
        message: "Your email is not verified yet. Verify it with Google to continue.",
      });
    }

    res.json({ success: true, message: "Logged in.", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Login failed.");
  }
});

// POST /api/auth/google   { credential, verify_email?, role?, phone?, blood_group?, district?, city? }
// Sign in / sign up / verify email with Google. The frontend sends Google's ID token;
// we verify it with Google, then issue our normal JWT. Existing accounts with the same
// email are linked and marked verified, since Google already verified the address —
// this is also how a normal sign-up finishes its email verification.
// New accounts need the same extra details as normal registration (phone, and for
// donors blood group + district + city) because Google does not provide them.
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
router.post("/google", loginLimiter, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    if (!process.env.GOOGLE_CLIENT_ID) {
      return fail(res, 503, "Google sign-in is not set up on the server yet.");
    }
    const credential = text(req.body.credential);
    if (!credential) return fail(res, 400, "Missing Google credential.");

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      return fail(res, 401, "Google sign-in could not be verified. Please try again.");
    }
    if (!payload?.email || !payload.email_verified) {
      return fail(res, 401, "Your Google email is not verified.");
    }
    const email = payload.email.toLowerCase();
    const verifyEmail = text(req.body.verify_email).toLowerCase();
    if (verifyEmail && verifyEmail !== email) {
      return fail(res, 400, `That Google account is ${email}, but this account signed up with ${verifyEmail}. Please choose the same email in Google.`);
    }
    const googleId = payload.sub;
    const fullName = text(payload.name) || email.split("@")[0];

    const [rows] = await conn.query(
      "SELECT id, full_name, email, role, is_active, google_id FROM users WHERE google_id = ? OR email = ? LIMIT 1",
      [googleId, email]
    );
    let user = rows[0];

    if (user) {
      if (!user.is_active) return fail(res, 403, "Your account has been blocked by an admin.");
      if (!user.google_id) {
        await conn.query("UPDATE users SET google_id = ?, email_verified = 1 WHERE id = ?", [googleId, user.id]);
      } else {
        await conn.query("UPDATE users SET email_verified = 1 WHERE id = ?", [user.id]);
      }
    } else {
      // Brand-new account: collect the details Google cannot give us
      const role = req.body.role === "donor" ? "donor" : req.body.role === "seeker" ? "seeker" : "";
      const phone = text(req.body.phone);
      if (!role || !isPhone(phone)) {
        return res.status(409).json({
          success: false,
          code: "GOOGLE_NEW_USER",
          message: "No account with this Google email yet. Please create an account first (choose donor/seeker and add your phone), then use Google to sign in.",
        });
      }
      const bloodGroup = text(req.body.blood_group);
      const district = text(req.body.district);
      const city = text(req.body.city);
      if (role === "donor" && (!BLOOD_GROUPS.includes(bloodGroup) || !district || !city)) {
        return fail(res, 400, "Donors also need a blood group, district and city. Fill those in, then tap Continue with Google again.");
      }
      // Random unusable password; Google is how this account signs in
      const hash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
      await conn.beginTransaction();
      const [result] = await conn.query(
        "INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, google_id) VALUES (?, ?, ?, ?, ?, 1, ?)",
        [fullName, email, phone, hash, role, googleId]
      );
      if (role === "donor") {
        await conn.query(
          "INSERT INTO donor_profiles (user_id, blood_group, district, city) VALUES (?, ?, ?, ?)",
          [result.insertId, bloodGroup, district, city]
        );
      }
      await conn.commit();
      user = { id: result.insertId, full_name: fullName, email, role };
    }

    res.json({ success: true, message: "Logged in with Google.", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    try { await conn.rollback(); } catch {}
    console.error(err);
    fail(res, 500, "Google sign-in failed.");
  } finally {
    conn.release();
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

export default router;