-- ============================================================
-- ZipRide — College Electric Scooty Rental System
-- MySQL Database Schema
-- 
-- Run this file in your MySQL client or phpMyAdmin
-- to set up the database before using the PHP API.
-- ============================================================

CREATE DATABASE IF NOT EXISTS zipride_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zipride_db;

-- ============================================================
-- SCOOTIES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS scooties (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    scooty_id   VARCHAR(20) NOT NULL UNIQUE,          -- e.g. ZR-001
    model       VARCHAR(100) NOT NULL,                 -- e.g. Ola S1 Pro
    battery_km  INT NOT NULL DEFAULT 100,              -- Range in km
    status      ENUM('available','rented','maintenance') NOT NULL DEFAULT 'available',
    color       VARCHAR(50) DEFAULT 'Black',
    odometer    DECIMAL(10,2) DEFAULT 0.00,            -- Total km on the scooty
    total_rides INT DEFAULT 0,
    total_km    DECIMAL(10,2) DEFAULT 0.00,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status)
) ENGINE=InnoDB;

-- ============================================================
-- STUDENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS students (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    student_id  VARCHAR(30) NOT NULL UNIQUE,          -- e.g. CS21B042
    name        VARCHAR(100) NOT NULL,
    mobile      VARCHAR(15) NOT NULL,
    total_rides INT DEFAULT 0,
    total_spent DECIMAL(10,2) DEFAULT 0.00,
    last_ride   TIMESTAMP NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- RIDES TABLE (Bookings + Active + Completed)
-- ============================================================
CREATE TABLE IF NOT EXISTS rides (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    student_id      VARCHAR(30) NOT NULL,
    student_name    VARCHAR(100) NOT NULL,
    mobile          VARCHAR(15) NOT NULL,
    scooty_id       VARCHAR(20) NOT NULL,
    ride_date       DATE NOT NULL,
    start_time      TIME NOT NULL,
    duration_hours  DECIMAL(4,1) NULL,               -- Estimated duration
    start_odo       DECIMAL(10,2) NOT NULL,           -- Starting odometer
    end_odo         DECIMAL(10,2) NULL,               -- Ending odometer (filled on completion)
    km_travelled    DECIMAL(10,2) NULL,               -- Computed: end - start
    amount          DECIMAL(10,2) NULL,               -- km * rate
    purpose         VARCHAR(200) DEFAULT 'Campus ride',
    status          ENUM('active','completed','cancelled') NOT NULL DEFAULT 'active',
    completed_at    TIMESTAMP NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_student (student_id),
    INDEX idx_scooty  (scooty_id),
    FOREIGN KEY (scooty_id) REFERENCES scooties(scooty_id) ON UPDATE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- SETTINGS TABLE (Key-Value store)
-- ============================================================
CREATE TABLE IF NOT EXISTS settings (
    `key`       VARCHAR(50) PRIMARY KEY,
    `value`     VARCHAR(255) NOT NULL,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Default settings
INSERT INTO settings (`key`, `value`) VALUES
    ('cost_per_km', '5.00'),
    ('college_name', 'My College'),
    ('contact_email', 'admin@college.edu'),
    ('contact_phone', '0000000000')
ON DUPLICATE KEY UPDATE `value` = VALUES(`value`);

-- ============================================================
-- ACTIVITY LOG TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS activity_log (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    type        VARCHAR(30) NOT NULL,    -- 'booked', 'completed', 'added', etc.
    title       VARCHAR(200) NOT NULL,
    sub         VARCHAR(200),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_created (created_at)
) ENGINE=InnoDB;

-- ============================================================
-- SAMPLE DATA (Optional — remove in production)
-- ============================================================
INSERT IGNORE INTO scooties (scooty_id, model, battery_km, status, color, odometer) VALUES
    ('ZR-001', 'Ola S1 Pro',    120, 'available',   'Midnight Black', 234),
    ('ZR-002', 'Ather 450X',    85,  'available',   'Space Grey',     567),
    ('ZR-003', 'TVS iQube',     100, 'available',   'Pearl White',    890),
    ('ZR-004', 'Bajaj Chetak',  95,  'maintenance', 'Indigo Blue',    1200),
    ('ZR-005', 'Ola S1',        110, 'available',   'Neo Mint',       150),
    ('ZR-006', 'Hero Vida V1',  80,  'available',   'Racing Red',     320);

INSERT IGNORE INTO students (student_id, name, mobile, total_rides, total_spent) VALUES
    ('CS21B042', 'Rohit Sharma',   '9876543210', 3,  150.00),
    ('EC21B015', 'Priya Singh',    '9988776655', 5,  280.00),
    ('ME21A008', 'Ajay Kumar',     '9123456780', 2,  130.00);

-- ============================================================
-- VIEWS (Useful for reporting)
-- ============================================================

-- View: Today's completed rides
CREATE OR REPLACE VIEW view_today_rides AS
SELECT 
    r.id, r.student_name, r.student_id, r.scooty_id,
    s.model, r.km_travelled, r.amount, r.completed_at
FROM rides r
JOIN scooties s ON r.scooty_id = s.scooty_id
WHERE r.status = 'completed' AND DATE(r.completed_at) = CURDATE();

-- View: Fleet summary
CREATE OR REPLACE VIEW view_fleet_summary AS
SELECT
    COUNT(*) as total,
    SUM(status = 'available') as available,
    SUM(status = 'rented') as rented,
    SUM(status = 'maintenance') as maintenance,
    SUM(total_rides) as total_rides,
    SUM(total_km) as total_km
FROM scooties;

-- View: Top students by spending
CREATE OR REPLACE VIEW view_top_students AS
SELECT student_id, name, total_rides, total_spent, last_ride
FROM students
ORDER BY total_spent DESC;
