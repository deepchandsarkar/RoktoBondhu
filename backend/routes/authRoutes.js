import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import pool from "../config/db.js";
import authMiddleware from "../middleware/authMiddleware.js";
import rateLimit from "express-rate-limit";
import { sendResetEmail, sendVerificationEmail, verificationRequired, emailConfigured, clientUrl } from "../utils/email.js";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Brakes against password guessing and mail spam (per IP).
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
const mailLimiter = limiter(15, 10, "Too many email requests. Please wait a few minutes and try again."); // resend / forgot password
const verifyLimiter = limiter(15, 60, "Too many attempts. Please wait a few minutes and try again."); // tokens are 256-bit, so this is only a safety net

const MIN_PASSWORD = 8;

// Creates a one-time email verification link (valid 24 hours) and sends it
async function issueVerification(userId, email, name) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await pool.query("DELETE FROM email_verifications WHERE user_id = ?", [userId]);
  await pool.query(
    "INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR))",
    [userId, tokenHash]
  );
  await sendVerificationEmail(email, name, `${clientUrl()}/verify-email/${token}`);
}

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

    // Real email addresses only: the user must click the link we email before they can log in
    if (verificationRequired()) {
      let sent = true;
      if (!emailConfigured()) {
        // Verification is forced on but no mail service is set up: nothing would
        // actually be sent, so say so instead of claiming an email is on its way.
        sent = false;
        console.error("Verification email NOT sent: email is not configured on the server (set BREVO_API_KEY + EMAIL_FROM, or EMAIL_USER + EMAIL_PASS).");
      } else {
        try {
          await issueVerification(user.id, email, fullName);
        } catch (mailErr) {
          sent = false;
          console.error("Verification email failed:", mailErr.code || "", mailErr.message);
        }
      }
      return res.status(201).json({
        success: true,
        needs_verification: true,
        email_sent: sent,
        email,
        message: sent
          ? "Account created. Check your email and click the confirmation link."
          : "Your account was created, but the confirmation email could not be sent. This is a server email problem, not your fault. Please try Resend in a minute, or contact the admin if it keeps failing.",
      });
    }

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
    if (!user.email_verified && user.role !== "admin" && verificationRequired()) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        message: "Please confirm your email first. We sent you a link when you signed up.",
      });
    }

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
router.post("/forgot-password", mailLimiter, async (req, res) => {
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

      await sendResetEmail(rows[0].email, `${clientUrl()}/reset-password/${token}`);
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
    if (password.length < MIN_PASSWORD) return fail(res, 400, `Password must be at least ${MIN_PASSWORD} characters.`);

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) return fail(res, 400, "This reset link is invalid or has expired.");

    const hash = await bcrypt.hash(password, 10);
    await pool.query("UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?", [hash, rows[0].user_id]);
    await pool.query("DELETE FROM password_resets WHERE user_id = ?", [rows[0].user_id]);

    res.json({ success: true, message: "Password updated. You can log in now." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not reset the password.");
  }
});

// POST /api/auth/verify-email   { token }  -> confirms the email and logs the user in
router.post("/verify-email", verifyLimiter, async (req, res) => {
  try {
    const token = text(req.body.token);
    if (!token) return fail(res, 400, "Invalid confirmation link.");

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM email_verifications WHERE token_hash = ? AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) return fail(res, 400, "This confirmation link is invalid or has expired. Log in to get a new one.");

    await pool.query("UPDATE users SET email_verified = 1 WHERE id = ?", [rows[0].user_id]);
    await pool.query("DELETE FROM email_verifications WHERE user_id = ?", [rows[0].user_id]);

    const [users] = await pool.query(
      "SELECT id, full_name, email, role, is_active FROM users WHERE id = ?",
      [rows[0].user_id]
    );
    const user = users[0];
    if (!user || !user.is_active) return fail(res, 403, "Your account has been blocked by an admin.");

    res.json({ success: true, message: "Email confirmed. Welcome!", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not confirm your email.");
  }
});

// POST /api/auth/resend-verification   { email }
router.post("/resend-verification", mailLimiter, async (req, res) => {
  try {
    const email = text(req.body.email).toLowerCase();
    if (!isEmail(email)) return fail(res, 400, "Please enter a valid email.");

    const [rows] = await pool.query(
      "SELECT id, full_name, email, email_verified, is_active FROM users WHERE email = ?",
      [email]
    );
    const u = rows[0];
    if (u && u.is_active && !u.email_verified) {
      if (!emailConfigured()) {
        console.error("Resend verification NOT sent: email is not configured on the server.");
        return fail(res, 503, "Email sending is not set up on the server, so no confirmation email can be sent. Please contact the admin.");
      }
      await issueVerification(u.id, u.email, u.full_name);
    }
    // Same answer either way, so nobody can probe which emails have accounts
    res.json({ success: true, message: "If that account still needs confirming, a new link is on its way." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not send the email. Please try again in a minute.");
  }
});

export default router;import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import pool from "../config/db.js";
import authMiddleware from "../middleware/authMiddleware.js";
import rateLimit from "express-rate-limit";
import { OAuth2Client } from "google-auth-library";
import { sendResetEmail, sendVerificationEmail, verificationRequired, emailConfigured, clientUrl } from "../utils/email.js";

const router = express.Router();

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[\d\s-]{7,20}$/.test(v);
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// Brakes against password guessing and mail spam (per IP).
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
const mailLimiter = limiter(15, 10, "Too many email requests. Please wait a few minutes and try again."); // resend / forgot password
const verifyLimiter = limiter(15, 60, "Too many attempts. Please wait a few minutes and try again."); // tokens are 256-bit, so this is only a safety net

const MIN_PASSWORD = 8;

// Creates a one-time email verification link (valid 24 hours) and sends it
async function issueVerification(userId, email, name) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await pool.query("DELETE FROM email_verifications WHERE user_id = ?", [userId]);
  await pool.query(
    "INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR))",
    [userId, tokenHash]
  );
  await sendVerificationEmail(email, name, `${clientUrl()}/verify-email/${token}`);
}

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

    // Real email addresses only: the user must click the link we email before they can log in
    if (verificationRequired()) {
      let sent = true;
      if (!emailConfigured()) {
        // Verification is forced on but no mail service is set up: nothing would
        // actually be sent, so say so instead of claiming an email is on its way.
        sent = false;
        console.error("Verification email NOT sent: email is not configured on the server (set BREVO_API_KEY + EMAIL_FROM, or EMAIL_USER + EMAIL_PASS).");
      } else {
        try {
          await issueVerification(user.id, email, fullName);
        } catch (mailErr) {
          sent = false;
          console.error("Verification email failed:", mailErr.code || "", mailErr.message);
        }
      }
      return res.status(201).json({
        success: true,
        needs_verification: true,
        email_sent: sent,
        email,
        message: sent
          ? "Account created. Check your email and click the confirmation link."
          : "Your account was created, but the confirmation email could not be sent. This is a server email problem, not your fault. Please try Resend in a minute, or contact the admin if it keeps failing.",
      });
    }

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
    if (!user.email_verified && user.role !== "admin" && verificationRequired()) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_NOT_VERIFIED",
        message: "Please confirm your email first. We sent you a link when you signed up.",
      });
    }

    res.json({ success: true, message: "Logged in.", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Login failed.");
  }
});

// POST /api/auth/google   { credential, role?, phone?, blood_group?, district?, city? }
// Sign in / sign up with Google. The frontend sends Google's ID token; we verify it
// with Google, then issue our normal JWT. Existing accounts with the same email are
// linked (and marked verified, since Google already verified the address), so this
// also rescues accounts stuck waiting for a confirmation email.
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
      // Random unusable password; they can set a real one via Forgot password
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

// POST /api/auth/forgot-password
router.post("/forgot-password", mailLimiter, async (req, res) => {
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

      await sendResetEmail(rows[0].email, `${clientUrl()}/reset-password/${token}`);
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
    if (password.length < MIN_PASSWORD) return fail(res, 400, `Password must be at least ${MIN_PASSWORD} characters.`);

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) return fail(res, 400, "This reset link is invalid or has expired.");

    const hash = await bcrypt.hash(password, 10);
    await pool.query("UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?", [hash, rows[0].user_id]);
    await pool.query("DELETE FROM password_resets WHERE user_id = ?", [rows[0].user_id]);

    res.json({ success: true, message: "Password updated. You can log in now." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not reset the password.");
  }
});

// POST /api/auth/verify-email   { token }  -> confirms the email and logs the user in
router.post("/verify-email", verifyLimiter, async (req, res) => {
  try {
    const token = text(req.body.token);
    if (!token) return fail(res, 400, "Invalid confirmation link.");

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.query(
      "SELECT user_id FROM email_verifications WHERE token_hash = ? AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) return fail(res, 400, "This confirmation link is invalid or has expired. Log in to get a new one.");

    await pool.query("UPDATE users SET email_verified = 1 WHERE id = ?", [rows[0].user_id]);
    await pool.query("DELETE FROM email_verifications WHERE user_id = ?", [rows[0].user_id]);

    const [users] = await pool.query(
      "SELECT id, full_name, email, role, is_active FROM users WHERE id = ?",
      [rows[0].user_id]
    );
    const user = users[0];
    if (!user || !user.is_active) return fail(res, 403, "Your account has been blocked by an admin.");

    res.json({ success: true, message: "Email confirmed. Welcome!", token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not confirm your email.");
  }
});

// POST /api/auth/resend-verification   { email }
router.post("/resend-verification", mailLimiter, async (req, res) => {
  try {
    const email = text(req.body.email).toLowerCase();
    if (!isEmail(email)) return fail(res, 400, "Please enter a valid email.");

    const [rows] = await pool.query(
      "SELECT id, full_name, email, email_verified, is_active FROM users WHERE email = ?",
      [email]
    );
    const u = rows[0];
    if (u && u.is_active && !u.email_verified) {
      if (!emailConfigured()) {
        console.error("Resend verification NOT sent: email is not configured on the server.");
        return fail(res, 503, "Email sending is not set up on the server, so no confirmation email can be sent. Please contact the admin.");
      }
      await issueVerification(u.id, u.email, u.full_name);
    }
    // Same answer either way, so nobody can probe which emails have accounts
    res.json({ success: true, message: "If that account still needs confirming, a new link is on its way." });
  } catch (err) {
    console.error(err);
    fail(res, 500, "Could not send the email. Please try again in a minute.");
  }
});

export default router;