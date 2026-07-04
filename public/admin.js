const API = "/api";
const ADMIN_REFRESH_INTERVAL = 10000;
let adminRefreshTimer = null;
let isAdminDataLoading = false;

const ADMIN_SESSION_KEY = "easyRentalsAdminLoggedIn";
const loginCard = document.querySelector(".admin-login-card");
const mainSection = document.getElementById("mainSection");
const logoutBtn = document.getElementById("logoutBtn");

const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", login);
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", logout);
}

function showAdminPanel() {
  if (loginCard) loginCard.style.display = "none";
  if (mainSection) mainSection.classList.remove("hidden");
  if (logoutBtn) logoutBtn.classList.remove("hidden");
}

function showLoginPanel() {
  if (loginCard) loginCard.style.display = "block";
  if (mainSection) mainSection.classList.add("hidden");
  if (logoutBtn) logoutBtn.classList.add("hidden");
}

async function openAdminSession() {
  showAdminPanel();
  await loadAllAdminData();
  startAdminAutoRefresh();
}

function logout() {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  if (adminRefreshTimer) clearInterval(adminRefreshTimer);
  adminRefreshTimer = null;
  showLoginPanel();
  showMessage("Logged out successfully", "success");
}

async function login(e) {
  e.preventDefault();
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();

  try {
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();

    if (!data.success) {
      showMessage("Invalid username or password", "error");
      return;
    }

    sessionStorage.setItem(ADMIN_SESSION_KEY, "true");
    await openAdminSession();
  } catch (err) {
    console.error(err);
    showMessage("Server error - is the server running?", "error");
  }
}

function showMessage(text, type) {
  const box = document.getElementById("messageBox");
  if (!box) return;
  box.textContent = text;
  box.className = `message-box ${type}`;
  box.classList.remove("hidden");
}

async function loadAllAdminData() {
  if (isAdminDataLoading) return;

  isAdminDataLoading = true;

  try {
    await Promise.all([loadSummary(), loadCustomers(), loadPayments(), loadRentals(), loadVehicles()]);
    updateSyncStatus(`Last updated: ${new Date().toLocaleTimeString("en-IN")}`);
  } catch (err) {
    console.error("Admin refresh error:", err);
    updateSyncStatus("Auto-refresh failed. Retrying...");
  } finally {
    isAdminDataLoading = false;
  }
}

function updateSyncStatus(text) {
  const status = document.getElementById("adminSyncStatus");
  if (!status) return;
  status.textContent = text;
}

function startAdminAutoRefresh() {
  if (adminRefreshTimer) {
    clearInterval(adminRefreshTimer);
  }

  adminRefreshTimer = setInterval(() => {
    if (document.hidden) return;
    loadAllAdminData();
  }, ADMIN_REFRESH_INTERVAL);
}

async function loadSummary() {
  try {
    const res = await fetch(`${API}/dashboard/summary`);
    const data = await res.json();

    document.getElementById("stats").innerHTML = `
      <div class="stat-box"><span class="stat-label">Vehicles</span><span class="stat-num">${data.vehicles}</span></div>
      <div class="stat-box"><span class="stat-label">Customers</span><span class="stat-num">${data.customers}</span></div>
      <div class="stat-box"><span class="stat-label">Total Rentals</span><span class="stat-num">${data.rentals}</span></div>
      <div class="stat-box"><span class="stat-label">Active Rentals</span><span class="stat-num">${data.activeRentals}</span></div>
      <div class="stat-box"><span class="stat-label">Most Rented Vehicle</span><span class="stat-num">${data.mostRentedVehicle || "None"}</span></div>
    `;
  } catch (err) {
    console.error("Summary error:", err);
  }
}

async function loadCustomers() {
  const res = await fetch(`${API}/customers`);
  const data = await res.json();
  const tbody = document.querySelector("#customersTable tbody");
  if (!tbody) return;
  const sortedCustomers = [...data].sort((a, b) => Number(a.id) - Number(b.id));

  tbody.innerHTML = sortedCustomers.length === 0
    ? `<tr><td colspan="6">No customers yet.</td></tr>`
    : sortedCustomers.map((c) => `
      <tr>
        <td>${c.id}</td>
        <td>${c.first_name} ${c.last_name}</td>
        <td>${c.age}</td>
        <td>${c.phone}</td>
        <td>${c.address}</td>
        <td>${c.license_number}</td>
      </tr>
    `).join("");
}

async function loadPayments() {
  const res = await fetch(`${API}/payments`);
  const data = await res.json();
  const tbody = document.querySelector("#paymentsTable tbody");
  if (!tbody) return;
  const sortedPayments = [...data].sort((a, b) => Number(a.id) - Number(b.id));

  tbody.innerHTML = sortedPayments.length === 0
    ? `<tr><td colspan="7">No payment records yet.</td></tr>`
    : sortedPayments.map((p) => `
      <tr>
        <td>${p.id}</td>
        <td>${p.rental_id}</td>
        <td>${p.first_name} ${p.last_name}</td>
        <td>${p.customer_phone}</td>
        <td>${p.vehicle_name}</td>
        <td>Rs ${p.amount}</td>
        <td><span class="status-badge ${p.status === "Paid" ? "badge-paid" : "badge-pending"}">${p.status}</span></td>
      </tr>
    `).join("");
}

async function loadRentals() {
  const res = await fetch(`${API}/rentals`);
  const data = await res.json();
  const tbody = document.querySelector("#rentalsTable tbody");
  if (!tbody) return;
  const sortedRentals = [...data].sort((a, b) => Number(a.id) - Number(b.id));

  tbody.innerHTML = sortedRentals.length === 0
    ? `<tr><td colspan="10">No rentals yet.</td></tr>`
    : sortedRentals.map((r) => {
      const pickup = new Date(r.pickup_datetime).toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
      const drop = new Date(r.drop_datetime).toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
      return `
        <tr>
          <td>${r.id}</td>
          <td>${r.first_name} ${r.last_name}</td>
          <td>${r.vehicle_name}</td>
          <td>${r.registration_number ? r.registration_number : "-"}</td>
          <td>${pickup}</td>
          <td>${drop}</td>
          <td>${r.total_hours} hrs</td>
          <td>Rs ${r.total_cost}</td>
          <td><span class="status-badge ${r.rental_status === "Completed" ? "badge-completed" : "badge-active"}">${r.rental_status}</span></td>
          <td>
            ${r.rental_status !== "Completed"
              ? `<button onclick="completeRental(${r.id})">Mark Returned</button>`
              : "Returned"}
          </td>
        </tr>
      `;
    }).join("");
}

async function loadVehicles() {
  const res = await fetch(`${API}/vehicles/all`);
  const data = await res.json();
  const tbody = document.querySelector("#vehiclesTable tbody");
  if (!tbody) return;
  const sortedVehicles = [...data].sort((a, b) => Number(a.id) - Number(b.id));

  tbody.innerHTML = sortedVehicles.length === 0
    ? `<tr><td colspan="6">No vehicles found.</td></tr>`
    : sortedVehicles.map((v) => `
      <tr>
        <td>${v.id}</td>
        <td>${v.name}</td>
        <td>${v.model}</td>
        <td>${v.registration_number}</td>
        <td>Rs ${v.price_per_hour}/hr</td>
        <td><span class="status-badge ${v.status === "Available" ? "badge-available" : "badge-rented"}">${v.status}</span></td>
      </tr>
    `).join("");
}

async function completeRental(rentalId) {
  if (!confirm("Mark this rental as returned? The vehicle will become available again.")) return;
  const res = await fetch(`${API}/rentals/complete/${rentalId}`, { method: "PUT" });
  const data = await res.json();
  alert(data.message || data.error);
  await loadAllAdminData();
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && mainSection && !mainSection.classList.contains("hidden")) {
    loadAllAdminData();
  }
});


if (sessionStorage.getItem(ADMIN_SESSION_KEY) === "true") {
  openAdminSession();
} else {
  showLoginPanel();
}
