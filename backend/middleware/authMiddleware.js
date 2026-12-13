import jwt from "jsonwebtoken";
import pool from "../config/db.js";

const readToken = (req) => {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
};

// Checks the "Authorization: Bearer <token>" header and sets req.user = { id, role }.
// Role and "blocked" state are read from the database on every request,
// so when an admin blocks someone or changes a role it applies immediately.
export default async function authMiddleware(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ success: false, message: "Please log in first." });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ success: false, message: "Session expired. Please log in again." });
  }

  try {
    const [rows] = await pool.query("SELECT id, role, is_active, email_verified FROM users WHERE id = ?", [payload.id]);
    const user = rows[0];
    if (!user) return res.status(401).json({ success: false, message: "Account not found. Please log in again." });
    if (!user.is_active) return res.status(403).json({ success: false, message: "Your account has been blocked by an admin." });
    if (!user.email_verified) return res.status(403).json({ success: false, code: "EMAIL_NOT_VERIFIED", message: "Your email is not verified yet. Verify it with Google to continue." });
    req.user = { id: user.id, role: user.role };
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Could not verify your session." });
  }
}

// Like authMiddleware, but never blocks: sets req.user when a valid token is present.
export async function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query("SELECT id, role, is_active, email_verified FROM users WHERE id = ?", [payload.id]);
    if (rows[0]?.is_active && rows[0]?.email_verified) req.user = { id: rows[0].id, role: rows[0].role };
  } catch {
    // bad or expired token: treat as a guest
  }
  next();
}

// Use after authMiddleware:  router.get("/x", authMiddleware, requireRole("donor"), handler)
export const requireRole = (role) => (req, res, next) =>
  req.user?.role === role
    ? next()
    : res.status(403).json({ success: false, message: `Only ${role}s can do this.` });

export const requireAdmin = requireRole("admin");
