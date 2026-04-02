<?php
/**
 * ZipRide — College Electric Scooty Rental Management System
 * PHP Backend API (api.php)
 * 
 * Requirements: PHP 7.4+, MySQL/MariaDB
 * 
 * Usage:
 *   GET  api.php?action=get_scooties
 *   POST api.php  with JSON body: {"action": "add_scooty", ...}
 * 
 * Set DB credentials below and import schema from schema.sql
 */

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

// ====================== DB CONFIG ======================
define('DB_HOST', 'localhost');
define('DB_NAME', 'zipride_db');
define('DB_USER', 'root');         // Change to your DB username
define('DB_PASS', '');             // Change to your DB password
define('DB_CHARSET', 'utf8mb4');

// ====================== DB CONNECTION ======================
function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];
        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Database connection failed: ' . $e->getMessage()]);
            exit;
        }
    }
    return $pdo;
}

// ====================== HELPERS ======================
function respond(bool $success, $data = null, string $message = ''): void {
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data'    => $data,
    ]);
    exit;
}

function getInput(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function sanitize(string $str): string {
    return trim(htmlspecialchars($str, ENT_QUOTES, 'UTF-8'));
}

function validate(array $data, array $required): ?string {
    foreach ($required as $field) {
        if (!isset($data[$field]) || $data[$field] === '' || $data[$field] === null) {
            return "Field '$field' is required.";
        }
    }
    return null;
}

// ====================== ROUTER ======================
$method = $_SERVER['REQUEST_METHOD'];
$action = '';

if ($method === 'GET') {
    $action = $_GET['action'] ?? '';
} else {
    $input = getInput();
    $action = $input['action'] ?? '';
}

switch ($action) {

    // -------------------- SCOOTIES --------------------
    case 'get_scooties':
        getScooties();
        break;

    case 'add_scooty':
        addScooty($input);
        break;

    case 'update_scooty_status':
        updateScootyStatus($input);
        break;

    case 'delete_scooty':
        deleteScooty($input);
        break;

    // -------------------- SETTINGS --------------------
    case 'get_settings':
        getSettings();
        break;

    case 'update_settings':
        updateSettings($input);
        break;

    // -------------------- BOOKINGS / RIDES --------------------
    case 'create_booking':
        createBooking($input);
        break;

    case 'get_active_rides':
        getActiveRides();
        break;

    case 'complete_ride':
        completeRide($input);
        break;

    // -------------------- STUDENTS --------------------
    case 'get_students':
        getStudents();
        break;

    // -------------------- REPORTS --------------------
    case 'get_completed_rides':
        getCompletedRides();
        break;

    case 'get_dashboard_stats':
        getDashboardStats();
        break;

    // -------------------- DEFAULT --------------------
    default:
        http_response_code(400);
        respond(false, null, 'Unknown action: ' . $action);
}

// ====================== FLEET FUNCTIONS ======================

function getScooties(): void {
    $db = getDB();
    $stmt = $db->query("SELECT * FROM scooties ORDER BY created_at DESC");
    respond(true, $stmt->fetchAll());
}

function addScooty(array $data): void {
    $err = validate($data, ['scooty_id', 'model', 'battery_km']);
    if ($err) { respond(false, null, $err); return; }

    $db = getDB();
    $check = $db->prepare("SELECT id FROM scooties WHERE scooty_id = ?");
    $check->execute([strtoupper($data['scooty_id'])]);
    if ($check->fetch()) { respond(false, null, "Scooty ID already exists."); return; }

    $stmt = $db->prepare("
        INSERT INTO scooties (scooty_id, model, battery_km, status, color, odometer)
        VALUES (?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([
        strtoupper(sanitize($data['scooty_id'])),
        sanitize($data['model']),
        (int)$data['battery_km'],
        in_array($data['status'] ?? '', ['available', 'maintenance']) ? $data['status'] : 'available',
        sanitize($data['color'] ?? 'Black'),
        (float)($data['odometer'] ?? 0),
    ]);

    logActivity('added', "New scooty added: " . strtoupper($data['scooty_id']), $data['model']);
    respond(true, ['id' => $db->lastInsertId()], "Scooty added successfully.");
}

function updateScootyStatus(array $data): void {
    $err = validate($data, ['scooty_id', 'status']);
    if ($err) { respond(false, null, $err); return; }

    $allowed = ['available', 'maintenance', 'rented'];
    if (!in_array($data['status'], $allowed)) { respond(false, null, "Invalid status."); return; }

    $db = getDB();
    // Prevent changing status of a rented scooty manually
    $check = $db->prepare("SELECT status FROM scooties WHERE scooty_id = ?");
    $check->execute([$data['scooty_id']]);
    $row = $check->fetch();
    if (!$row) { respond(false, null, "Scooty not found."); return; }
    if ($row['status'] === 'rented' && $data['status'] !== 'available') {
        respond(false, null, "Cannot change status of a rented scooty."); return;
    }

    $stmt = $db->prepare("UPDATE scooties SET status = ? WHERE scooty_id = ?");
    $stmt->execute([$data['status'], $data['scooty_id']]);
    respond(true, null, "Status updated.");
}

function deleteScooty(array $data): void {
    $err = validate($data, ['scooty_id']);
    if ($err) { respond(false, null, $err); return; }

    $db = getDB();
    $check = $db->prepare("SELECT status FROM scooties WHERE scooty_id = ?");
    $check->execute([$data['scooty_id']]);
    $row = $check->fetch();
    if (!$row) { respond(false, null, "Scooty not found."); return; }
    if ($row['status'] === 'rented') { respond(false, null, "Cannot delete a rented scooty."); return; }

    $stmt = $db->prepare("DELETE FROM scooties WHERE scooty_id = ?");
    $stmt->execute([$data['scooty_id']]);
    respond(true, null, "Scooty deleted.");
}

// ====================== SETTINGS ======================

function getSettings(): void {
    $db = getDB();
    $stmt = $db->query("SELECT * FROM settings");
    $rows = $stmt->fetchAll();
    $settings = [];
    foreach ($rows as $r) { $settings[$r['key']] = $r['value']; }
    respond(true, $settings);
}

function updateSettings(array $data): void {
    $db = getDB();
    foreach ($data as $key => $value) {
        if ($key === 'action') continue;
        $stmt = $db->prepare("INSERT INTO settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = ?");
        $stmt->execute([$key, $value, $value]);
    }
    respond(true, null, "Settings updated.");
}

// ====================== BOOKING / RIDES ======================

function createBooking(array $data): void {
    $err = validate($data, ['student_name', 'student_id', 'mobile', 'scooty_id', 'ride_date', 'start_time', 'start_odo']);
    if ($err) { respond(false, null, $err); return; }

    if (!preg_match('/^\d{10}$/', $data['mobile'])) {
        respond(false, null, "Invalid mobile number (must be 10 digits)."); return;
    }

    $db = getDB();
    // Check scooty availability
    $check = $db->prepare("SELECT status FROM scooties WHERE scooty_id = ?");
    $check->execute([strtoupper($data['scooty_id'])]);
    $scooty = $check->fetch();
    if (!$scooty || $scooty['status'] !== 'available') {
        respond(false, null, "Scooty is not available."); return;
    }

    // Register or update student
    $studentStmt = $db->prepare("
        INSERT INTO students (student_id, name, mobile)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE name = VALUES(name), mobile = VALUES(mobile)
    ");
    $studentStmt->execute([strtoupper(sanitize($data['student_id'])), sanitize($data['student_name']), sanitize($data['mobile'])]);

    // Create ride
    $stmt = $db->prepare("
        INSERT INTO rides (student_id, student_name, mobile, scooty_id, ride_date, start_time, duration_hours, start_odo, purpose, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    ");
    $stmt->execute([
        strtoupper(sanitize($data['student_id'])),
        sanitize($data['student_name']),
        sanitize($data['mobile']),
        strtoupper(sanitize($data['scooty_id'])),
        sanitize($data['ride_date']),
        sanitize($data['start_time']),
        !empty($data['duration_hours']) ? (float)$data['duration_hours'] : null,
        (float)$data['start_odo'],
        sanitize($data['purpose'] ?? 'Campus ride'),
    ]);
    $rideId = $db->lastInsertId();

    // Mark scooty as rented
    $upd = $db->prepare("UPDATE scooties SET status = 'rented' WHERE scooty_id = ?");
    $upd->execute([strtoupper($data['scooty_id'])]);

    logActivity('booked', "Booking created for " . $data['student_name'], "Scooty: " . $data['scooty_id']);
    respond(true, ['ride_id' => $rideId], "Booking created successfully.");
}

function getActiveRides(): void {
    $db = getDB();
    $stmt = $db->query("SELECT r.*, s.model FROM rides r JOIN scooties s ON r.scooty_id = s.scooty_id WHERE r.status = 'active' ORDER BY r.created_at DESC");
    respond(true, $stmt->fetchAll());
}

function completeRide(array $data): void {
    $err = validate($data, ['ride_id', 'end_odo']);
    if ($err) { respond(false, null, $err); return; }

    $db = getDB();
    // Get ride
    $rideStmt = $db->prepare("SELECT * FROM rides WHERE id = ? AND status = 'active'");
    $rideStmt->execute([$data['ride_id']]);
    $ride = $rideStmt->fetch();
    if (!$ride) { respond(false, null, "Active ride not found."); return; }

    $endOdo = (float)$data['end_odo'];
    if ($endOdo <= $ride['start_odo']) { respond(false, null, "Ending odometer must be greater than start."); return; }

    $km = $endOdo - $ride['start_odo'];

    // Get rate
    $rateStmt = $db->prepare("SELECT `value` FROM settings WHERE `key` = 'cost_per_km'");
    $rateStmt->execute();
    $rateRow = $rateStmt->fetch();
    $rate = $rateRow ? (float)$rateRow['value'] : 5.0;
    $amount = $km * $rate;

    // Update ride
    $upd = $db->prepare("UPDATE rides SET end_odo = ?, km_travelled = ?, amount = ?, status = 'completed', completed_at = NOW() WHERE id = ?");
    $upd->execute([$endOdo, $km, $amount, $ride['id']]);

    // Update scooty
    $scootyUpd = $db->prepare("UPDATE scooties SET status = 'available', odometer = ?, total_rides = total_rides + 1, total_km = total_km + ? WHERE scooty_id = ?");
    $scootyUpd->execute([$endOdo, $km, $ride['scooty_id']]);

    // Update student stats
    $studUpd = $db->prepare("UPDATE students SET total_rides = total_rides + 1, total_spent = total_spent + ?, last_ride = NOW() WHERE student_id = ?");
    $studUpd->execute([$amount, $ride['student_id']]);

    logActivity('completed', "Ride completed: " . $ride['student_name'], $km . " km — ₹" . number_format($amount, 2));

    respond(true, [
        'km' => $km,
        'amount' => $amount,
        'rate' => $rate,
        'student_name' => $ride['student_name'],
        'scooty_id' => $ride['scooty_id'],
    ], "Ride completed. Amount: ₹" . number_format($amount, 2));
}

// ====================== STUDENTS ======================

function getStudents(): void {
    $db = getDB();
    $stmt = $db->query("SELECT * FROM students ORDER BY total_rides DESC");
    respond(true, $stmt->fetchAll());
}

// ====================== REPORTS ======================

function getCompletedRides(): void {
    $db = getDB();
    $stmt = $db->query("SELECT r.*, s.model FROM rides r JOIN scooties s ON r.scooty_id = s.scooty_id WHERE r.status = 'completed' ORDER BY r.completed_at DESC");
    respond(true, $stmt->fetchAll());
}

function getDashboardStats(): void {
    $db = getDB();

    $fleet = $db->query("SELECT status, COUNT(*) as count FROM scooties GROUP BY status")->fetchAll();
    $fleetStats = ['available' => 0, 'rented' => 0, 'maintenance' => 0, 'total' => 0];
    foreach ($fleet as $row) {
        $fleetStats[$row['status']] = (int)$row['count'];
        $fleetStats['total'] += (int)$row['count'];
    }

    $today = date('Y-m-d');
    $todayRevStmt = $db->prepare("SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as rides, COALESCE(SUM(km_travelled),0) as km FROM rides WHERE status='completed' AND DATE(completed_at) = ?");
    $todayRevStmt->execute([$today]);
    $todayStats = $todayRevStmt->fetch();

    $totalRevStmt = $db->query("SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as rides, COALESCE(SUM(km_travelled),0) as km FROM rides WHERE status='completed'");
    $totalStats = $totalRevStmt->fetch();

    $rateStmt = $db->prepare("SELECT `value` FROM settings WHERE `key` = 'cost_per_km'");
    $rateStmt->execute();
    $rateRow = $rateStmt->fetch();

    respond(true, [
        'fleet'         => $fleetStats,
        'today'         => $todayStats,
        'total'         => $totalStats,
        'cost_per_km'   => $rateRow ? (float)$rateRow['value'] : 5.0,
    ]);
}

// ====================== ACTIVITY LOGGER ======================

function logActivity(string $type, string $title, string $sub): void {
    try {
        $db = getDB();
        $stmt = $db->prepare("INSERT INTO activity_log (type, title, sub) VALUES (?, ?, ?)");
        $stmt->execute([$type, $title, $sub]);
    } catch (Exception $e) {
        // Silently fail
    }
}
