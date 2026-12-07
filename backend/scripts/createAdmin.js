// Creates (or resets) the admin account from ADMIN_* values in backend/.env
// Run once:  npm run create-admin
import "dotenv/config";
import bcrypt from "bcryptjs";
import pool from "../config/db.js";
import migrate from "../config/migrate.js";

const name = (process.env.ADMIN_NAME || "RoktoBondhu Admin").trim();
const email = (process.env.ADMIN_EMAIL || "admin@gmail.com").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "10203040";

if (!email || password.length < 8) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in backend/.env first.");
  process.exit(1);
}

try {
  await migrate();
  const hash = await bcrypt.hash(password, 10);
  const [rows] = await pool.query("SELECT id FROM users WHERE email = ?", [email]);

  if (rows.length) {
    await pool.query(
      "UPDATE users SET role = 'admin', is_active = 1, email_verified = 1, password_hash = ?, full_name = ? WHERE id = ?"
      [hash, name, rows[0].id]
    );
    await pool.query("DELETE FROM donor_profiles WHERE user_id = ?", [rows[0].id]);
    console.log(`Updated ${email}: it is now an admin with the password from .env`);
  } else {
    await pool.query(
      "INSERT INTO users (full_name, email, phone, password_hash, role, email_verified) VALUES (?, ?, ?, ?, 'admin', 1)"
      [name, email, "00000000000", hash]
    );
    console.log(`Admin created: ${email}`);
  }
  console.log("Log in at http://localhost:5173/admin/login");
} catch (err) {
  console.error("Failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
