import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "roktobondhu",
  waitForConnections: true,
  connectionLimit: 10,
  // IMPORTANT: DATE columns come back as plain "2025-01-15" strings.
  // Without this, JS turns them into Date objects and UTC+6 shifts the day.
  dateStrings: ["DATE"],
  // Cloud databases (TiDB Cloud, Aiven...) need an encrypted connection: set DB_SSL=true
  ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
});

// Cloud databases run on UTC. Use Bangladesh time so "today", NOW() and created_at match local time.
pool.pool.on("connection", (conn) => {
  conn.query(`SET time_zone = '${process.env.DB_TIMEZONE || "+06:00"}'`);
});

export default pool;
