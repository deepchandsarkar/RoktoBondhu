import pool from "./db.js";

/*
  Brings an older roktobondhu database up to date when the server starts.
  Safe to run every time: it only adds what is missing and never deletes data.
  (Same changes as database/migration_admin_events.sql, so you don't have to run SQL by hand.)
*/

async function hasColumn(table, column) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function hasIndex(table, index) {
  const [rows] = await pool.query(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, index]
  );
  return rows.length > 0;
}

async function columnType(table, column) {
  const [rows] = await pool.query(
    `SELECT COLUMN_TYPE AS type, IS_NULLABLE AS nullable FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0];
}

export default async function migrate() {
  const done = [];
  const run = async (label, sql) => {
    await pool.query(sql);
    done.push(label);
  };

  // users: admin role + blocked flag
  const role = await columnType("users", "role");
  if (role && !role.type.includes("'admin'")) {
    await run("users.role admin", "ALTER TABLE users MODIFY role ENUM('donor','seeker','admin') NOT NULL DEFAULT 'seeker'");
  }
  if (!(await hasColumn("users", "is_active"))) {
    await run("users.is_active", "ALTER TABLE users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role");
  }
    // users: email verification (everyone who already exists counts as verified, so nobody gets locked out)
  if (!(await hasColumn("users", "email_verified"))) {
    await run("users.email_verified", "ALTER TABLE users ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active");
    await pool.query("UPDATE users SET email_verified = 1");
  }
  // users: Google sign-in (links a Google account to the user)
  // Column and unique index are added separately: some MySQL-compatible
  // databases (e.g. TiDB) reject ADD COLUMN ... UNIQUE in one statement.
  if (!(await hasColumn("users", "google_id"))) {
    await run("users.google_id", "ALTER TABLE users ADD COLUMN google_id VARCHAR(255) NULL AFTER email_verified");
  }
  if (!(await hasIndex("users", "idx_users_google_id"))) {
    await run("users.google_id unique", "ALTER TABLE users ADD UNIQUE INDEX idx_users_google_id (google_id)");
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      token_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      INDEX idx_token (token_hash),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

  // blood_requests: emergency requests without an account
  const seeker = await columnType("blood_requests", "seeker_id");
  if (seeker && seeker.nullable === "NO") {
    await run("blood_requests.seeker_id NULL", "ALTER TABLE blood_requests MODIFY seeker_id INT NULL");
  }
  if (!(await hasColumn("blood_requests", "is_emergency"))) {
    await run("blood_requests.is_emergency", "ALTER TABLE blood_requests ADD COLUMN is_emergency TINYINT(1) NOT NULL DEFAULT 0 AFTER status");
  }
  if (!(await hasColumn("blood_requests", "requester_name"))) {
    await run("blood_requests.requester_name", "ALTER TABLE blood_requests ADD COLUMN requester_name VARCHAR(100) NULL AFTER is_emergency");
  }
  if (!(await hasColumn("blood_requests", "tracking_code"))) {
    await run("blood_requests.tracking_code", "ALTER TABLE blood_requests ADD COLUMN tracking_code CHAR(12) NULL UNIQUE AFTER requester_name");
  }
  if (!(await hasIndex("blood_requests", "idx_emergency"))) {
    await run("blood_requests.idx_emergency", "ALTER TABLE blood_requests ADD INDEX idx_emergency (is_emergency, status, created_at)");
  }

  // events + registrations
  await pool.query(`
    CREATE TABLE IF NOT EXISTS events (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      title       VARCHAR(150) NOT NULL,
      type        ENUM('medical_checkup','blood_grouping','donation_camp','awareness','other') NOT NULL DEFAULT 'other',
      description TEXT NOT NULL,
      venue       VARCHAR(200) NOT NULL,
      district    VARCHAR(80)  NOT NULL,
      city        VARCHAR(80)  NOT NULL,
      event_date  DATE NOT NULL,
      start_time  TIME NULL,
      end_time    TIME NULL,
      capacity    INT NULL,
      image_url   VARCHAR(500) NULL,
      contact     VARCHAR(50)  NULL,
      status      ENUM('upcoming','cancelled','completed') NOT NULL DEFAULT 'upcoming',
      created_by  INT NULL,
      created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_date (status, event_date),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS event_registrations (
      event_id   INT NOT NULL,
      user_id    INT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (event_id, user_id),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
    )`);

  if (done.length) console.log(`Database updated: ${done.join(", ")}`);
}