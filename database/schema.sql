-- =====================================================================
-- RoktoBondhu: complete database (MySQL / MariaDB)
-- Run this whole file in phpMyAdmin -> SQL tab.
--
-- WARNING: the first line DELETES the old "roktobondhu" database and
-- everything in it. That is what you want for a fresh start.
-- =====================================================================

DROP DATABASE IF EXISTS roktobondhu;
CREATE DATABASE roktobondhu CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE roktobondhu;

-- Everyone who signs up (donors and seekers)
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  phone         VARCHAR(20)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('donor','seeker','admin') NOT NULL DEFAULT 'seeker',
  is_active     TINYINT(1) NOT NULL DEFAULT 1,     -- admin can block an account (0 = blocked)
  email_verified TINYINT(1) NOT NULL DEFAULT 0,    -- 1 once the user clicked the link in the email
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Extra details, only for users with role = 'donor'
CREATE TABLE donor_profiles (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  user_id            INT NOT NULL UNIQUE,
  blood_group        ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  district           VARCHAR(80)  NOT NULL,
  city               VARCHAR(80)  NOT NULL,
  address            VARCHAR(255) NULL,            -- private, never sent to other users
  last_donation_date DATE NULL,                    -- plain DATE: no timezone problems
  is_available       TINYINT(1) NOT NULL DEFAULT 1,
  INDEX idx_search (blood_group, district, city),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- A blood request. donor_id is NULL for an "open" request (no donor chosen).
-- status: open -> (a donor accepts) accepted
--         pending (sent to one donor) -> accepted / declined
--         cancelled (by the seeker)
CREATE TABLE blood_requests (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  seeker_id          INT NULL,                  -- NULL = guest emergency request (no account)
  donor_id           INT NULL,
  patient_name       VARCHAR(100) NOT NULL,
  blood_group        ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  units_needed       TINYINT NOT NULL DEFAULT 1,
  hospital_name      VARCHAR(150) NOT NULL,
  district           VARCHAR(80)  NOT NULL DEFAULT '',
  city               VARCHAR(80)  NOT NULL DEFAULT '',
  contact_number     VARCHAR(20)  NOT NULL,
  required_date      DATE NOT NULL,
  additional_message VARCHAR(500) NULL,
  status             ENUM('open','pending','accepted','declined','cancelled') NOT NULL DEFAULT 'open',
  is_emergency       TINYINT(1) NOT NULL DEFAULT 0,
  requester_name     VARCHAR(100) NULL,          -- who asked (guests have no account)
  tracking_code      CHAR(12) NULL UNIQUE,       -- guests check status with /track/<code>
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_seeker (seeker_id),
  INDEX idx_donor (donor_id, status),
  INDEX idx_open (status, blood_group),
  INDEX idx_emergency (is_emergency, status, created_at),
  FOREIGN KEY (seeker_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (donor_id)  REFERENCES users(id) ON DELETE SET NULL
);

-- Events posted by admins: free medical check-ups, blood grouping, donation camps...
CREATE TABLE events (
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
  capacity    INT NULL,                              -- NULL = no limit
  image_url   VARCHAR(500) NULL,
  contact     VARCHAR(50)  NULL,
  status      ENUM('upcoming','cancelled','completed') NOT NULL DEFAULT 'upcoming',
  created_by  INT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_date (status, event_date),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Users who signed up to attend an event
CREATE TABLE event_registrations (
  event_id   INT NOT NULL,
  user_id    INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, user_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
);

CREATE TABLE email_verifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_token (token_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


-- Password reset links (only a hash of the token is stored)
CREATE TABLE password_resets (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_token (token_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
