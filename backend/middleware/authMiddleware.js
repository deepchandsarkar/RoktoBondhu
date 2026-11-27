import jwt from "jsonwebtoken";

// Checks the "Authorization: Bearer <token>" header and sets req.user = { id, role }
export default function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: "Please log in first." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch {
    res.status(401).json({ success: false, message: "Session expired. Please log in again." });
  }
}

// Use after authMiddleware:  router.get("/x", authMiddleware, requireRole("donor"), handler)
export const requireRole = (role) => (req, res, next) =>
  req.user?.role === role
    ? next()
    : res.status(403).json({ success: false, message: `Only ${role}s can do this.` });
