import "dotenv/config";
import express from "express";
import cors from "cors";
import pool from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import donorRoutes from "./routes/donorRoutes.js";
import requestRoutes from "./routes/requestRoutes.js";

if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET in backend/.env. Copy .env.example to .env first.");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/donors", donorRoutes);
app.use("/api/blood-requests", requestRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Welcome to RoktoBondhu API!" });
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

app.listen(PORT, () => {
  console.log(`RoktoBondhu server running on port ${PORT}`);
});
