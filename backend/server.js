import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import pool from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import donorRoutes from "./routes/donorRoutes.js";
import requestRoutes from "./routes/requestRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import migrate from "./config/migrate.js";

if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET in backend/.env. Copy .env.example to .env first.");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((u) => u.trim().replace(/\/$/, ""))
  .filter(Boolean);
// Behind Render / Railway / Fly the real visitor IP is in X-Forwarded-For. Without this every visitor
// looks like the same IP, so the rate limits would block everyone together.
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "100kb" }));

app.use("/api/auth", authRoutes);
app.use("/api/donors", donorRoutes);
app.use("/api/blood-requests", requestRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/admin", adminRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Welcome to RoktoBondhu API!" });
});

// Public numbers for the home page
// Public numbers for the home page
app.get("/api/stats", async (req, res) => {
  try {
    const [[row]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM donor_profiles dp JOIN users u ON u.id = dp.user_id WHERE u.is_active = 1 AND u.email_verified = 1) AS donors,
        (SELECT COUNT(*) FROM donor_profiles dp JOIN users u ON u.id = dp.user_id WHERE u.is_active = 1 AND u.email_verified = 1 AND dp.is_available = 1) AS available,
        (SELECT COUNT(*) FROM blood_requests WHERE status = 'accepted') AS matched,
        (SELECT COUNT(*) FROM events WHERE status = 'upcoming' AND event_date >= CURDATE()) AS upcoming_events`);
    // Available donors per blood group, for the home page quick panel
    const [groups] = await pool.query(`
      SELECT dp.blood_group, COUNT(*) AS n
      FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
      WHERE u.is_active = 1 AND u.email_verified = 1 AND dp.is_available = 1
      GROUP BY dp.blood_group`);
    const n = (v) => Number(v || 0);
    res.json({
      success: true,
      stats: {
        donors: n(row.donors),
        available: n(row.available),
        matched: n(row.matched),
        upcoming_events: n(row.upcoming_events),
        available_by_group: Object.fromEntries(groups.map((g) => [g.blood_group, n(g.n)])),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to load stats." });
  }
});

// Open http://localhost:5000/db-test to check the database connection
app.get("/db-test", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS connected");
    res.json({ message: "RoktoBondhu database connected successfully!", database: rows });
  } catch (error) {
    console.error("Database error:", error.message);
    res.status(500).json({ message: "Database connection failed!" });
  }
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found." });
});

// Update an older database automatically (adds missing columns/tables, keeps all data), then start
migrate()
  .catch((err) => console.error("Database update failed:", err.message))
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`RoktoBondhu server running on port ${PORT}`);
    });
  });
