/**
 * ZipRide — College Electric Scooty Rental Management System
 * Main Application Logic (app.js)
 */

// =================== DATA STORE ===================
let state = {
    scooties: [],
    bookings: [],
    activeRides: [],
    completedRides: [],
    students: {},
    costPerKm: 5,
    currentBill: null,
    activity: []
};

// =================== INIT ===================
window.addEventListener('DOMContentLoaded', () => {
    loadState();        // Step 1: load real data from localStorage first

    // Migrate: remove stale demo ride that may be saved from old version
    const demoIdx = state.activeRides.findIndex(r => r.id === 'RIDE-DEMO-1');
    if (demoIdx !== -1) {
        state.activeRides.splice(demoIdx, 1);
        // Also free up ZR-003 if it was locked by demo ride
        const zr3 = state.scooties.find(s => s.id === 'ZR-003');
        if (zr3 && zr3.status === 'rented') zr3.status = 'available';
        saveState();
    }

    seedDemoData();     // Step 2: only seeds if scooties is still empty after loadState
    setTodayDate();
    refreshAll();
    updateDropdowns();
    setInterval(updateTimers, 60000);
    setInterval(() => {
        // Auto-refresh from localStorage every 5 seconds to pick up student bookings
        loadState();
        updateTopbar();
        if (document.getElementById('page-rides')?.classList.contains('active')) renderActiveRides();
        if (document.getElementById('page-dashboard')?.classList.contains('active')) renderDashboard();
        if (document.getElementById('page-billing')?.classList.contains('active')) { renderBillingDropdown(); renderPaymentHistory(); }
        if (document.getElementById('page-students')?.classList.contains('active')) renderStudentsTable();
    }, 5000);
});

function setTodayDate() {
    const today = new Date().toISOString().split('T')[0];
    const dateField = document.getElementById('bookDate');
    if (dateField) dateField.value = today;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeField = document.getElementById('bookStartTime');
    if (timeField) timeField.value = `${hh}:${mm}`;
}

// =================== LOCAL STORAGE ===================
function saveState() {
    try {
        // Merge with current localStorage to preserve any student registrations
        // made from the student portal while admin panel is open
        let current = {};
        try {
            const raw = localStorage.getItem('zipride_state');
            if (raw) current = JSON.parse(raw);
        } catch(e) {}
        
        // Merge students: localStorage students take priority for new registrations
        // Admin in-memory students take priority for ride stats (totalRides, totalSpent)
        const mergedStudents = { ...(current.students || {}), ...state.students };
        // But if localStorage has a student that in-memory doesn't know about, keep it
        Object.keys(current.students || {}).forEach(sid => {
            if (!state.students[sid]) mergedStudents[sid] = current.students[sid];
        });

        const merged = { ...state, students: mergedStudents };
        localStorage.setItem('zipride_state', JSON.stringify(merged));
    } catch (e) { console.warn('Could not save state', e); }
}

function loadState() {
    try {
        const saved = localStorage.getItem('zipride_state');
        if (saved) {
            const parsed = JSON.parse(saved);
            // Deep merge: preserve nested objects like students
            state = { ...state, ...parsed };
            // Ensure students is always the full saved copy
            if (parsed.students) state.students = parsed.students;
            if (parsed.scooties) state.scooties = parsed.scooties;
            if (parsed.activeRides) state.activeRides = parsed.activeRides;
            if (parsed.completedRides) state.completedRides = parsed.completedRides;
            if (parsed.activity) state.activity = parsed.activity;
        }
    } catch (e) { console.warn('Could not load state', e); }
}

// =================== NAVIGATION ===================
function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('page-' + pageId)?.classList.add('active');
    document.querySelector(`[data-page="${pageId}"]`)?.classList.add('active');
    const labels = { dashboard: 'Dashboard', fleet: 'Fleet Manager', booking: 'Book a Ride', rides: 'Active Rides', billing: 'Billing', students: 'Students', reports: 'Reports' };
    document.getElementById('breadcrumb').textContent = labels[pageId] || pageId;

    if (pageId === 'dashboard') renderDashboard();
    if (pageId === 'fleet') renderFleetTable();
    if (pageId === 'booking') { updateBookingDropdown(); renderPrebookings(); }
    if (pageId === 'rides') renderActiveRides();
    if (pageId === 'billing') { renderBillingDropdown(); renderPaymentHistory(); }
    if (pageId === 'students') renderStudentsTable();
    if (pageId === 'reports') renderReports();
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

// =================== REFRESH ALL ===================
function refreshAll() {
    updateTopbar();
    renderDashboard();
    renderFleetTable();
    renderActiveRides();
    updateDropdowns();
    renderPrebookings();
    renderPaymentHistory();
    renderStudentsTable();
    renderReports();
}

// =================== TOPBAR ===================
function updateTopbar() {
    const avail = state.scooties.filter(s => s.status === 'available').length;
    const rented = state.scooties.filter(s => s.status === 'rented').length;
    document.getElementById('topAvailable').textContent = avail;
    document.getElementById('topRiding').textContent = rented;
}

// =================== DASHBOARD ===================
function renderDashboard() {
    loadState(); // Always pull latest from localStorage
    const total = state.scooties.length;
    const available = state.scooties.filter(s => s.status === 'available').length;
    const rented = state.scooties.filter(s => s.status === 'rented').length;
    const maintenance = state.scooties.filter(s => s.status === 'maintenance').length;

    animateCounter('statTotal', total);
    animateCounter('statAvailable', available);
    animateCounter('statRented', rented);
    animateCounter('statMaintenance', maintenance);

    // Today's revenue
    const today = new Date().toDateString();
    const todayRides = state.completedRides.filter(r => new Date(r.completedAt).toDateString() === today);
    const totalRevToday = todayRides.reduce((sum, r) => sum + r.amount, 0);
    const totalKmToday = todayRides.reduce((sum, r) => sum + r.km, 0);

    document.getElementById('todayRevenue').textContent = totalRevToday.toFixed(0);
    document.getElementById('ridesCompleted').textContent = todayRides.length;
    document.getElementById('avgCost').textContent = todayRides.length ? `₹${(totalRevToday / todayRides.length).toFixed(0)}` : '₹0';
    document.getElementById('totalKm').textContent = totalKmToday.toFixed(1) + ' km';
    document.getElementById('displayRate').textContent = `₹${state.costPerKm}/km`;

    // Fleet visual
    const visual = document.getElementById('fleetVisual');
    if (!visual) return;
    if (state.scooties.length === 0) {
        visual.innerHTML = '<p style="color:var(--text-dim);font-size:13px;">Add scooties to see fleet visual</p>';
    } else {
        visual.innerHTML = state.scooties.map(s => `
            <div class="fleet-dot ${s.status}" title="${s.id} — ${s.status}">
                🛵
            </div>
        `).join('');
    }

    // Activity
    const actList = document.getElementById('recentActivity');
    if (state.activity.length === 0) {
        actList.innerHTML = '<div class="empty-state"><i class="fas fa-clock"></i><p>No recent activity</p></div>';
    } else {
        const recent = [...state.activity].reverse().slice(0, 8);
        actList.innerHTML = recent.map(a => `
            <div class="activity-item">
                <div class="activity-dot ${a.type}"></div>
                <div class="activity-info">
                    <div class="activity-title">${a.title}</div>
                    <div class="activity-sub">${a.sub}</div>
                </div>
                <div class="activity-time">${a.time}</div>
            </div>
        `).join('');
    }

    updateTopbar();
}

function animateCounter(id, target) {
    const el = document.getElementById(id);
    if (!el) return;
    const start = parseInt(el.textContent) || 0;
    const diff = target - start;
    const dur = 400;
    const startTime = performance.now();
    function tick(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / dur, 1);
        el.textContent = Math.round(start + diff * progress);
        if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

// =================== FLEET MANAGER ===================
function updateRate() {
    const val = parseFloat(document.getElementById('costPerKm').value);
    if (isNaN(val) || val <= 0) { showToast('Enter a valid rate', 'error'); return; }
    state.costPerKm = val;
    saveState();
    document.getElementById('currentRateDisplay').textContent = `₹${val}/km`;
    showToast(`Rate updated to ₹${val}/km`, 'success');
    document.getElementById('displayRate').textContent = `₹${val}/km`;
}

function setFleetCount() {
    const count = parseInt(document.getElementById('fleetCount').value);
    if (isNaN(count) || count < 1) { showToast('Enter a valid fleet count', 'error'); return; }
    showToast(`Fleet size set to ${count} (add individual scooties below)`, 'info');
}

function addScooty(e) {
    e.preventDefault();
    const id = document.getElementById('scootyId').value.trim().toUpperCase();
    const model = document.getElementById('scootyModel').value.trim();
    const battery = parseInt(document.getElementById('scootyBattery').value);
    const status = document.getElementById('scootyStatus').value;
    const color = document.getElementById('scootyColor').value.trim() || 'Black';
    const odo = parseInt(document.getElementById('scootyOdo').value) || 0;

    if (!id || !model || !battery) { showToast('Please fill all required fields', 'error'); return; }
    if (state.scooties.find(s => s.id === id)) { showToast(`Scooty ${id} already exists`, 'error'); return; }

    const scooty = { id, model, battery, status, color, odo, addedAt: new Date().toISOString(), totalRides: 0, totalKm: 0 };
    state.scooties.push(scooty);
    addActivity('added', `New scooty added: ${id}`, model, 'Scooty');
    saveState();
    renderFleetTable();
    renderDashboard();
    updateDropdowns();
    e.target.reset();
    showToast(`✓ Scooty ${id} added to fleet`, 'success');
}

function renderFleetTable(filter = '') {
    const tbody = document.getElementById('fleetTableBody');
    if (!tbody) return;
    let data = state.scooties;
    if (filter) data = data.filter(s => s.id.toLowerCase().includes(filter) || s.model.toLowerCase().includes(filter));

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-row"><i class="fas fa-motorcycle"></i> ${filter ? 'No results found' : 'No scooties added yet'}</td></tr>`;
        return;
    }

    tbody.innerHTML = data.map(s => `
        <tr>
            <td><strong style="color:var(--accent);font-family:var(--font-display)">${s.id}</strong></td>
            <td>${s.model}</td>
            <td><i class="fas fa-battery-three-quarters" style="color:var(--green);margin-right:5px"></i>${s.battery} km</td>
            <td>${s.color}</td>
            <td>${s.odo.toFixed(0)} km</td>
            <td><span class="status-badge ${s.status}">${capitalize(s.status)}</span></td>
            <td>
                <div class="tbl-actions">
                    <button class="tbl-btn" onclick="openStatusModal('${s.id}')"><i class="fas fa-edit"></i> Edit</button>
                    <button class="tbl-btn red" onclick="deleteScooty('${s.id}')"><i class="fas fa-trash"></i></button>
                </div>
            </td>
        </tr>
    `).join('');
}

function filterFleet(val) { renderFleetTable(val.toLowerCase()); }

function deleteScooty(id) {
    if (state.scooties.find(s => s.id === id)?.status === 'rented') {
        showToast('Cannot delete a scooty on rent', 'error'); return;
    }
    if (!confirm(`Delete scooty ${id}? This cannot be undone.`)) return;
    state.scooties = state.scooties.filter(s => s.id !== id);
    saveState();
    renderFleetTable();
    renderDashboard();
    updateDropdowns();
    showToast(`Scooty ${id} removed`, 'info');
}

function openStatusModal(id) {
    const s = state.scooties.find(s => s.id === id);
    if (!s) return;
    document.getElementById('editScootyId').value = id;
    document.getElementById('editScootyStatus').value = s.status;
    document.getElementById('statusModal').classList.add('open');
}

function saveScootyStatus() {
    const id = document.getElementById('editScootyId').value;
    const newStatus = document.getElementById('editScootyStatus').value;
    const scooty = state.scooties.find(s => s.id === id);
    if (scooty) {
        if (scooty.status === 'rented' && newStatus !== 'rented') {
            showToast('Cannot change status of a rented scooty manually', 'error'); return;
        }
        scooty.status = newStatus;
        saveState();
        renderFleetTable();
        renderDashboard();
        updateDropdowns();
        showToast(`${id} status updated to ${newStatus}`, 'success');
    }
    closeModal('statusModal');
}

function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

// =================== BOOKING ===================
function updateBookingDropdown() {
    loadState(); // Always pull latest from localStorage
    const sel = document.getElementById('bookScootySelect');
    if (!sel) return;
    const avail = state.scooties.filter(s => s.status === 'available');
    sel.innerHTML = '<option value="">-- Choose Available Scooty --</option>' +
        avail.map(s => `<option value="${s.id}">${s.id} — ${s.model} (${s.battery}km battery)</option>`).join('');
}

function updateDropdowns() {
    updateBookingDropdown();
    renderBillingDropdown();
}

function createBooking(e) {
    e.preventDefault();
    const name = document.getElementById('bookStudentName').value.trim();
    const studentId = document.getElementById('bookStudentId').value.trim().toUpperCase();
    const mobile = document.getElementById('bookMobile').value.trim();
    const scootyId = document.getElementById('bookScootySelect').value;
    const date = document.getElementById('bookDate').value;
    const startTime = document.getElementById('bookStartTime').value;
    const duration = document.getElementById('bookDuration').value;
    const startOdo = parseFloat(document.getElementById('bookStartOdo').value);
    const purpose = document.getElementById('bookPurpose').value.trim();

    if (!name || !studentId || !mobile || !scootyId || !date || !startTime || isNaN(startOdo)) {
        showToast('Please fill all required fields', 'error'); return;
    }

    if (mobile.length !== 10 || !/^\d+$/.test(mobile)) {
        showToast('Enter a valid 10-digit mobile number', 'error'); return;
    }

    const scooty = state.scooties.find(s => s.id === scootyId);
    if (!scooty || scooty.status !== 'available') {
        showToast('Selected scooty is not available', 'error'); return;
    }

    // Mark scooty as rented
    scooty.status = 'rented';

    // Register student if new
    if (!state.students[studentId]) {
        state.students[studentId] = { name, mobile, studentId, totalRides: 0, totalSpent: 0, lastRide: null };
    }

    const ride = {
        id: 'RIDE-' + Date.now(),
        studentName: name,
        studentId,
        mobile,
        scootyId,
        scootyModel: scooty.model,
        date,
        startTime,
        duration: duration || '—',
        startOdo,
        purpose: purpose || 'Campus ride',
        bookedAt: new Date().toISOString(),
        status: 'active'
    };

    state.activeRides.push(ride);
    addActivity('booked', `${name} booked ${scootyId}`, `${date} at ${startTime}`, 'Booking');

    saveState();
    updateDropdowns();
    renderDashboard();
    renderActiveRides();

    showToast(`✓ Booking confirmed for ${name} — ${scootyId}`, 'success');
    e.target.reset();
    setTodayDate();
    renderPrebookings();
    showPage('rides');
}

function renderPrebookings() {
    const container = document.getElementById('prebookingsList');
    if (!container) return;
    const activeBookings = state.activeRides;
    document.getElementById('prebookCount').textContent = activeBookings.length;

    if (activeBookings.length === 0) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-calendar-xmark"></i><p>No active bookings</p></div>';
        return;
    }

    container.innerHTML = activeBookings.map(b => `
        <div class="prebook-item">
            <div class="prebook-header">
                <div>
                    <div class="prebook-name">${b.studentName}</div>
                    <div class="prebook-id">${b.studentId}</div>
                </div>
                <span class="status-badge rented">Active</span>
            </div>
            <div class="prebook-details">
                <span><i class="fas fa-motorcycle"></i> ${b.scootyId} — ${b.scootyModel}</span><br>
                <span><i class="fas fa-calendar"></i> ${b.date} at ${b.startTime}</span><br>
                <span><i class="fas fa-map-marker-alt"></i> ${b.purpose}</span><br>
                <span><i class="fas fa-tachometer-alt"></i> Start: ${b.startOdo} km</span>
            </div>
        </div>
    `).join('');
}

// =================== ACTIVE RIDES ===================
function renderActiveRides() {
    loadState(); // Always pull latest from localStorage (student portal writes here)
    const grid = document.getElementById('activeRidesGrid');
    if (!grid) return;

    if (state.activeRides.length === 0) {
        grid.innerHTML = '<div class="empty-state large"><i class="fas fa-road"></i><p>No active rides right now</p></div>';
        return;
    }

    grid.innerHTML = state.activeRides.map(r => {
        const elapsed = getElapsed(r.bookedAt);
        const estCost = (r.duration && r.duration !== '—') ? (parseFloat(r.duration) * 15 * state.costPerKm).toFixed(0) : '—';
        return `
            <div class="ride-card">
                <div class="ride-scooty-id">${r.scootyId}</div>
                <div class="ride-student">
                    <strong>${r.studentName}</strong>
                    ${r.studentId} · ${r.mobile}
                </div>
                <div class="ride-meta">
                    <span><i class="fas fa-motorcycle"></i> ${r.scootyModel}</span>
                    <span><i class="fas fa-map-marker-alt"></i> ${r.purpose}</span>
                    <span><i class="fas fa-tachometer-alt"></i> Start Odo: ${r.startOdo} km</span>
                    <span><i class="fas fa-calendar"></i> ${r.date} — ${r.startTime}</span>
                </div>
                <div class="ride-timer">
                    <div class="pulse-dot"></div>
                    Live · ${elapsed}
                </div>
                <button class="btn-sm ride-end-btn" onclick="goToBilling('${r.id}')">
                    <i class="fas fa-flag-checkered"></i> End & Bill Ride
                </button>
            </div>
        `;
    }).join('');
}

function getElapsed(bookedAt) {
    const diff = Date.now() - new Date(bookedAt).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs}h ${rem}m`;
}

function updateTimers() { renderActiveRides(); }

function goToBilling(rideId) {
    showPage('billing');
    const sel = document.getElementById('billingRideSelect');
    if (sel) { sel.value = rideId; }
}

// =================== BILLING ===================
function renderBillingDropdown() {
    loadState(); // Always pull latest from localStorage
    const sel = document.getElementById('billingRideSelect');
    if (!sel) return;
    sel.innerHTML = '<option value="">-- Select Ride --</option>' +
        state.activeRides.map(r => `<option value="${r.id}">${r.scootyId} — ${r.studentName} (${r.date})</option>`).join('');
}

function calculateBill() {
    const rideId = document.getElementById('billingRideSelect').value;
    const endOdo = parseFloat(document.getElementById('endOdo').value);

    if (!rideId) { showToast('Please select an active ride', 'error'); return; }
    if (isNaN(endOdo)) { showToast('Enter valid ending odometer reading', 'error'); return; }

    const ride = state.activeRides.find(r => r.id === rideId);
    if (!ride) { showToast('Ride not found', 'error'); return; }

    const km = endOdo - ride.startOdo;
    if (km <= 0) { showToast('Ending reading must be greater than starting reading', 'error'); return; }

    const amount = km * state.costPerKm;
    state.currentBill = { ride, endOdo, km, amount };

    // Populate bill preview
    document.getElementById('billStudent').textContent = `${ride.studentName} (${ride.studentId})`;
    document.getElementById('billScooty').textContent = `${ride.scootyId} — ${ride.scootyModel}`;
    document.getElementById('billStartOdo').textContent = `${ride.startOdo} km`;
    document.getElementById('billEndOdo').textContent = `${endOdo} km`;
    document.getElementById('billKm').textContent = `${km.toFixed(2)} km`;
    document.getElementById('billRate').textContent = `₹${state.costPerKm}/km`;
    document.getElementById('billTotal').textContent = `₹${amount.toFixed(2)}`;

    document.getElementById('billPreview').style.display = 'block';
    document.getElementById('billPreview').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function finalizeRide() {
    if (!state.currentBill) return;
    const { ride, endOdo, km, amount } = state.currentBill;

    // Update scooty
    const scooty = state.scooties.find(s => s.id === ride.scootyId);
    if (scooty) {
        scooty.status = 'available';
        scooty.odo = endOdo;
        scooty.totalRides = (scooty.totalRides || 0) + 1;
        scooty.totalKm = (scooty.totalKm || 0) + km;
    }

    // Update student
    if (!state.students[ride.studentId]) {
        state.students[ride.studentId] = { name: ride.studentName, mobile: ride.mobile, studentId: ride.studentId, totalRides: 0, totalSpent: 0, lastRide: null };
    }
    const student = state.students[ride.studentId];
    student.totalRides++;
    student.totalSpent += amount;
    student.lastRide = new Date().toISOString();

    // Completed ride record
    const completed = {
        ...ride,
        endOdo,
        km,
        amount,
        completedAt: new Date().toISOString(),
        status: 'completed'
    };
    state.completedRides.push(completed);

    // Remove from active
    state.activeRides = state.activeRides.filter(r => r.id !== ride.id);

    addActivity('completed', `Ride completed: ${ride.studentName}`, `${km.toFixed(1)} km — ₹${amount.toFixed(0)}`, 'Billing');

    saveState();
    state.currentBill = null;
    document.getElementById('billPreview').style.display = 'none';
    document.getElementById('endOdo').value = '';
    renderBillingDropdown();
    renderPaymentHistory();
    renderDashboard();
    renderActiveRides();
    updateDropdowns();
    renderStudentsTable();
    renderReports();
    renderFleetTable();

    showToast(`✓ Ride finalized! ₹${amount.toFixed(2)} collected`, 'success');
}

function printBill() { window.print(); }

function renderPaymentHistory() {
    const container = document.getElementById('paymentHistory');
    if (!container) return;

    if (state.completedRides.length === 0) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-receipt"></i><p>No completed rides yet</p></div>';
        return;
    }

    const recent = [...state.completedRides].reverse().slice(0, 20);
    container.innerHTML = recent.map(r => `
        <div class="payment-item">
            <div>
                <div class="p-name">${r.studentName}</div>
                <div class="p-detail">${r.scootyId} · ${r.km.toFixed(1)} km · ${new Date(r.completedAt).toLocaleDateString('en-IN')}</div>
            </div>
            <div class="p-amount">₹${r.amount.toFixed(0)}</div>
        </div>
    `).join('');
}

// =================== STUDENTS ===================
function renderStudentsTable(filter = '') {
    loadState(); // Always pull latest from localStorage
    const tbody = document.getElementById('studentsTableBody');
    if (!tbody) return;
    let data = Object.values(state.students);
    if (filter) data = data.filter(s => s.name.toLowerCase().includes(filter) || s.studentId.toLowerCase().includes(filter));

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-row"><i class="fas fa-users"></i> ${filter ? 'No results' : 'No students yet'}</td></tr>`;
        return;
    }

    tbody.innerHTML = data.map(s => `
        <tr>
            <td><strong style="color:var(--accent)">${s.studentId}</strong></td>
            <td>${s.name}</td>
            <td>${s.mobile}</td>
            <td>${s.totalRides}</td>
            <td style="color:var(--accent2);font-weight:600">₹${(s.totalSpent || 0).toFixed(0)}</td>
            <td>${s.lastRide ? new Date(s.lastRide).toLocaleDateString('en-IN') : '—'}</td>
        </tr>
    `).join('');
}

function filterStudents(val) { renderStudentsTable(val.toLowerCase()); }

// =================== REPORTS ===================
function renderReports() {
    const total = state.completedRides.reduce((s, r) => s + r.amount, 0);
    const totalKm = state.completedRides.reduce((s, r) => s + r.km, 0);
    const totalRides = state.completedRides.length;

    document.getElementById('repTotalRevenue').textContent = '₹' + total.toFixed(0);
    document.getElementById('repTotalKm').textContent = totalKm.toFixed(0);
    document.getElementById('repTotalRides').textContent = totalRides;

    // Top scooty
    const scootyRides = {};
    state.completedRides.forEach(r => { scootyRides[r.scootyId] = (scootyRides[r.scootyId] || 0) + 1; });
    const top = Object.entries(scootyRides).sort((a, b) => b[1] - a[1])[0];
    document.getElementById('repTopScooty').textContent = top ? top[0] : '—';

    const tbody = document.getElementById('reportsTableBody');
    if (!tbody) return;

    if (state.completedRides.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-row"><i class="fas fa-chart-bar"></i> No data yet</td></tr>';
        return;
    }

    const sorted = [...state.completedRides].reverse();
    tbody.innerHTML = sorted.map(r => `
        <tr>
            <td>${new Date(r.completedAt).toLocaleDateString('en-IN')}</td>
            <td>${r.studentName} <small style="color:var(--text-dim)">(${r.studentId})</small></td>
            <td>${r.scootyId}</td>
            <td>${r.km.toFixed(1)} km</td>
            <td style="color:var(--accent2);font-weight:600">₹${r.amount.toFixed(2)}</td>
        </tr>
    `).join('');
}

function exportCSV() {
    if (state.completedRides.length === 0) { showToast('No data to export', 'error'); return; }
    const headers = ['Date', 'Student Name', 'Student ID', 'Mobile', 'Scooty ID', 'Model', 'Start KM', 'End KM', 'Distance KM', 'Rate/KM', 'Amount'];
    const rows = state.completedRides.map(r => [
        new Date(r.completedAt).toLocaleDateString('en-IN'),
        r.studentName, r.studentId, r.mobile,
        r.scootyId, r.scootyModel,
        r.startOdo, r.endOdo, r.km.toFixed(2),
        state.costPerKm, r.amount.toFixed(2)
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `zipride_report_${Date.now()}.csv`;
    a.click();
    showToast('CSV exported successfully', 'success');
}

// =================== ACTIVITY LOG ===================
function addActivity(type, title, sub, category) {
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    state.activity.push({ type, title, sub, category, time, timestamp: now.toISOString() });
    if (state.activity.length > 50) state.activity.shift();
}

// =================== UTILS ===================
function capitalize(s) { return s ? s[0].toUpperCase() + s.slice(1) : ''; }

function showToast(msg, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = `toast ${type} show`;
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

// =================== DEMO DATA (Seed if empty) ===================
function seedDemoData() {
    if (state.scooties.length > 0) return;
    state.costPerKm = 5;
    const demo = [
        { id: 'ZR-001', model: 'Ola S1 Pro', battery: 120, status: 'available', color: 'Midnight Black', odo: 234, totalRides: 12, totalKm: 234 },
        { id: 'ZR-002', model: 'Ather 450X', battery: 85, status: 'available', color: 'Space Grey', odo: 567, totalRides: 8, totalKm: 567 },
        { id: 'ZR-003', model: 'TVS iQube', status: 'available', battery: 100, color: 'Pearl White', odo: 890, totalRides: 20, totalKm: 890 },
        { id: 'ZR-004', model: 'Bajaj Chetak', battery: 95, status: 'maintenance', color: 'Indigo Blue', odo: 1200, totalRides: 30, totalKm: 1200 },
        { id: 'ZR-005', model: 'Ola S1', battery: 110, status: 'available', color: 'Neo Mint', odo: 150, totalRides: 6, totalKm: 150 },
        { id: 'ZR-006', model: 'Hero Vida V1', battery: 80, status: 'available', color: 'Racing Red', odo: 320, totalRides: 9, totalKm: 320 },
    ];
    demo.forEach(s => state.scooties.push({ ...s, addedAt: new Date().toISOString() }));

    // No fake demo rides - real rides come from student bookings
    // Only add demo students if they don't already exist (don't overwrite real registered students)
    if (!state.students['CS21B042']) state.students['CS21B042'] = { name: 'Rohit Sharma', mobile: '9876543210', studentId: 'CS21B042', totalRides: 3, totalSpent: 120, lastRide: new Date().toISOString() };

    // Demo completed rides - only seed if none exist yet
    if (state.completedRides.length === 0) {
        state.completedRides = [
            { id: 'R1', studentName: 'Priya Singh', studentId: 'EC21B015', mobile: '9988776655', scootyId: 'ZR-001', scootyModel: 'Ola S1 Pro', date: new Date().toISOString().split('T')[0], startOdo: 200, endOdo: 224, km: 24, amount: 120, completedAt: new Date(Date.now() - 3600000).toISOString() },
            { id: 'R2', studentName: 'Ajay Kumar', studentId: 'ME21A008', mobile: '9123456780', scootyId: 'ZR-002', scootyModel: 'Ather 450X', date: new Date().toISOString().split('T')[0], startOdo: 543, endOdo: 567, km: 24, amount: 120, completedAt: new Date(Date.now() - 7200000).toISOString() },
        ];
    }
    if (!state.students['EC21B015']) state.students['EC21B015'] = { name: 'Priya Singh', mobile: '9988776655', studentId: 'EC21B015', totalRides: 5, totalSpent: 280, lastRide: new Date().toISOString() };
    if (!state.students['ME21A008']) state.students['ME21A008'] = { name: 'Ajay Kumar', mobile: '9123456780', studentId: 'ME21A008', totalRides: 2, totalSpent: 130, lastRide: new Date().toISOString() };

    addActivity('added', 'Demo fleet initialized', '6 scooties added', 'System');
    addActivity('completed', 'Priya Singh completed ride', '24 km — ₹120', 'Billing');
    saveState();
}

// seedDemoData and refreshAll are called inside DOMContentLoaded after loadState()

function adminLogout() {
    sessionStorage.clear();
    window.location.href = 'login.html';
}
