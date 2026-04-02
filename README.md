# ZipRide — College Electric Scooty Rental System



> A full-stack web application for managing EV scooty rentals on campus.

\--------------------------------------------------------------------------------------------------------------------------------------

## &#x20;File Structure

\-------------------------------------
zipride/
├── index.html      ← Main frontend (all pages)
├── style.css       ← Complete stylesheet
├── app.js          ← Frontend logic (localStorage-based, works standalone)
├── api.php         ← PHP REST API (requires MySQL)
├── schema.sql      ← MySQL database schema + sample data
└── README.md       ← This file




------------------------------------------------------------------------------------------------------------------------------------------

## &#x20;Quick Start (Standalone — No PHP Needed)

\------------------------------------------------------------------------------------------------------------------------------------------

Just open `index.html` in any modern browser.  
The app uses **localStorage** to persist data — no server needed!

* Add scooties to your fleet
* Create bookings for students
* Track active rides in real time
* Calculate and finalize bills
* View reports and export to CSV



\------------------------------------------------------------------------------------------------------------------------------------------

## &#x20;Full Stack Setup (PHP + MySQL)

\------------------------------------------------------------------------------------------------------------------------------------------

### 1\. Requirements

* PHP 7.4+ (with PDO and pdo\_mysql extension enabled)
* MySQL 5.7+ or MariaDB 10.3+
* Any web server: Apache, Nginx, or XAMPP/WAMP/MAMP

### 2\. Database Setup

```bash
mysql -u root -p < schema.sql
```

Or open **phpMyAdmin**, paste the contents of `schema.sql` and execute.

### 3\. Configure DB Credentials

Open `api.php` and update:

```php
define('DB\\\_HOST', 'localhost');
define('DB\\\_NAME', 'zipride\\\_db');
define('DB\\\_USER', 'root');       // your MySQL username
define('DB\\\_PASS', '');           // your MySQL password
```

### 4\. Deploy

Place all files in your web server's root (e.g. `htdocs/zipride/`).  
Access via: `http://localhost/zipride/`





\------------------------------------------------------------------------------------------------------------------------------------------

## &#x20;PHP API Reference

\------------------------------------------------------------------------------------------------------------------------------------------

All requests go to `api.php`.





\------------------------------------------------------------------------------------------------------------------------------------------

### GET Endpoints

\------------------------------------------------------------------------------------------------------------------------------------------

|Action|Description|
|-|-|
|`?action=get\\\_scooties`|List all scooties|
|`?action=get\\\_active\\\_rides`|All active rides|
|`?action=get\\\_students`|All student records|
|`?action=get\\\_completed\\\_rides`|Completed rides history|
|`?action=get\\\_dashboard\\\_stats`|Dashboard summary stats|
|`?action=get\\\_settings`|App settings (rate, etc.)|

### POST Endpoints (JSON body)

|Action|Required Fields|
|-|-|
|`add\\\_scooty`|`scooty\\\_id`, `model`, `battery\\\_km`|
|`update\\\_scooty\\\_status`|`scooty\\\_id`, `status`|
|`delete\\\_scooty`|`scooty\\\_id`|
|`create\\\_booking`|`student\\\_name`, `student\\\_id`, `mobile`, `scooty\\\_id`, `ride\\\_date`, `start\\\_time`, `start\\\_odo`|
|`complete\\\_ride`|`ride\\\_id`, `end\\\_odo`|
|`update\\\_settings`|`cost\\\_per\\\_km`, etc.|





\------------------------------------------------------------------------------------------------------------------------------------------

### Example: Create Booking

\------------------------------------------------------------------------------------------------------------------------------------------

```javascript
const response = await fetch('api.php', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    action: 'create\\\_booking',
    student\\\_name: 'Rohit Sharma',
    student\\\_id: 'CS21B042',
    mobile: '9876543210',
    scooty\\\_id: 'ZR-001',
    ride\\\_date: '2024-06-15',
    start\\\_time: '10:30',
    start\\\_odo: 234,
    purpose: 'City market'
  })
});
const data = await response.json();
console.log(data); // { success: true, message: "Booking created successfully.", data: { ride\\\_id: 7 } }
```





\------------------------------------------------------------------------------------------------------------------------------------------

### Example: Complete Ride \& Get Bill

\------------------------------------------------------------------------------------------------------------------------------------------

```javascript
const response = await fetch('api.php', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    action: 'complete\\\_ride',
    ride\\\_id: 7,
    end\\\_odo: 258
  })
});
const data = await response.json();
// data.data = { km: 24, amount: 120, rate: 5, student\\\_name: 'Rohit Sharma', scooty\\\_id: 'ZR-001' }
```



\------------------------------------------------------------------------------------------------------------------------------------------

## Connecting Frontend to PHP API

\------------------------------------------------------------------------------------------------------------------------------------------

To switch from localStorage to the PHP backend, update `app.js`:

```javascript
const API = 'api.php';

// Example: Load scooties from PHP
async function loadScootiesFromAPI() {
    const res = await fetch(`${API}?action=get\\\_scooties`);
    const data = await res.json();
    if (data.success) state.scooties = data.data;
    renderFleetTable();
}
```



\------------------------------------------------------------------------------------------------------------------------------------------

## Features

\------------------------------------------------------------------------------------------------------------------------------------------

|Feature|Details|
|-|-|
| Fleet Manager|Add, edit, delete scooties with status tracking|
| Pre-Booking|Book a scooty for any date/time|
| Active Rides|Real-time ride monitoring with timers|
| Billing|Auto-calculate fare based on km + rate|
| Reports|Revenue, KM, ride analytics + CSV export|
| Students|Auto-register, track spending \& ride history|
| Rate Config|Set cost per km dynamically|
| Responsive|Works on mobile, tablet, and desktop|





\------------------------------------------------------------------------------------------------------------------------------------------

## Billing Formula

\------------------------------------------------------------------------------------------------------------------------------------------
Distance = End Odometer - Start Odometer (in km)
Total Cost = Distance × Cost per KM


Default rate: **₹5 per km** (configurable in Fleet Manager)





\------------------------------------------------------------------------------------------------------------------------------------------

## Design

\------------------------------------------------------------------------------------------------------------------------------------------

* **Font**: Syne (Display) + DM Sans (Body)
* **Theme**: Dark mode with electric blue + amber accents
* **Style**: Minimal, data-dense, professional admin dashboard

\------------------------------------------------------------------------------------------------------------------------------------------

*Built for college campuses to efficiently manage EV fleet rentals.*

