-- =====================================================================
-- Upgrade an EXISTING roktobondhu database (keeps your data).
-- Run in phpMyAdmin -> select "roktobondhu" -> SQL tab.
-- Not needed if you just ran a fresh schema.sql.
-- =====================================================================
USE roktobondhu;

ALTER TABLE users
  MODIFY role ENUM('donor','seeker','admin') NOT NULL DEFAULT 'seeker',
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role;

-- Emergency requests without an account
ALTER TABLE blood_requests
  MODIFY seeker_id INT NULL,
  ADD COLUMN is_emergency TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
  ADD COLUMN requester_name VARCHAR(100) NULL AFTER is_emergency,
  ADD COLUMN tracking_code CHAR(12) NULL UNIQUE AFTER requester_name,
  ADD INDEX idx_emergency (is_emergency, status, created_at);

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
);

CREATE TABLE IF NOT EXISTS event_registrations (
  event_id   INT NOT NULL,
  user_id    INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, user_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
);
