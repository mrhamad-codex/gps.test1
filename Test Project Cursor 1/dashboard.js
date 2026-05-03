const DASHBOARD_UNLOCK_KEY = "gps_dashboard_unlock_until";
const BOOKING_DB_KEY = "gps_bookings_db";

const statShipments = document.getElementById("stat-shipments");
const statRevenue = document.getElementById("stat-revenue");
const statProfit = document.getElementById("stat-profit");
const statPending = document.getElementById("stat-pending");
const statusBreakdown = document.getElementById("status-breakdown");
const paymentBreakdown = document.getElementById("payment-breakdown");
const dashboardMessage = document.getElementById("dashboard-message");
const lockNowBtn = document.getElementById("lock-now-btn");
const backBtn = document.getElementById("back-btn");
const chartCanvas = document.getElementById("finance-chart");

function formatAmount(value) {
  return Number(value || 0).toLocaleString("en-US");
}

function parseNumber(value) {
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function isPaidPayment(payment) {
  return String(payment || "").trim().toLowerCase() === "paid";
}

function isPendingPayment(payment) {
  const normalized = String(payment || "").trim().toLowerCase();
  return normalized === "pending" || normalized === "unpaid";
}

function getBookings() {
  const raw = localStorage.getItem(BOOKING_DB_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function renderBreakdown(container, countsMap) {
  container.innerHTML = "";
  const entries = [...countsMap.entries()];
  if (!entries.length) {
    container.innerHTML = `<div class="breakdown-row"><span>No data</span><strong>0</strong></div>`;
    return;
  }
  entries.forEach(([label, count]) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";
    row.innerHTML = `<span>${label}</span><strong>${count}</strong>`;
    container.appendChild(row);
  });
}

function renderDashboard() {
  const bookings = getBookings();
  const totalShipments = bookings.length;
  const totalRevenue = bookings.reduce((sum, b) => (isPaidPayment(b.payment) ? sum + parseNumber(b.total) : sum), 0);
  const totalProfit = bookings.reduce((sum, b) => (isPaidPayment(b.payment) ? sum + parseNumber(b.profit) : sum), 0);
  const pendingAmount = bookings.reduce((sum, b) => (
    isPendingPayment(b.payment) ? sum + parseNumber(b.total) + parseNumber(b.operationalCost) : sum
  ), 0);

  statShipments.textContent = formatAmount(totalShipments);
  statRevenue.textContent = formatAmount(totalRevenue);
  statProfit.textContent = formatAmount(totalProfit);
  statPending.textContent = formatAmount(pendingAmount);

  const statusCounts = new Map();
  const paymentCounts = new Map();
  bookings.forEach((b) => {
    statusCounts.set(b.status || "N/A", (statusCounts.get(b.status || "N/A") || 0) + 1);
    paymentCounts.set(b.payment || "N/A", (paymentCounts.get(b.payment || "N/A") || 0) + 1);
  });
  renderBreakdown(statusBreakdown, statusCounts);
  renderBreakdown(paymentBreakdown, paymentCounts);

  new Chart(chartCanvas, {
    type: "bar",
    data: {
      labels: ["Revenue", "Profit", "Pending"],
      datasets: [{
        label: "Amount",
        data: [totalRevenue, totalProfit, pendingAmount],
        backgroundColor: ["#2f8bff", "#00b575", "#ff9f2f"],
        borderRadius: 8
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#d4e6ff" }, grid: { color: "#233246" } },
        y: { ticks: { color: "#d4e6ff" }, grid: { color: "#233246" } }
      }
    }
  });
}

function lockAndReturn(message) {
  localStorage.removeItem(DASHBOARD_UNLOCK_KEY);
  window.location.href = `index.html${message ? `?msg=${encodeURIComponent(message)}` : ""}`;
}

function checkAccess() {
  const unlockUntil = Number(localStorage.getItem(DASHBOARD_UNLOCK_KEY) || 0);
  if (!unlockUntil || Date.now() > unlockUntil) {
    lockAndReturn("Dashboard access expired. Please unlock again.");
    return false;
  }

  const remainingMs = unlockUntil - Date.now();
  dashboardMessage.textContent = `Dashboard unlocked. Auto lock in ${Math.ceil(remainingMs / 1000)} seconds.`;
  setTimeout(() => {
    lockAndReturn("Dashboard auto-locked after 60 seconds.");
  }, remainingMs);
  return true;
}

lockNowBtn.addEventListener("click", () => {
  lockAndReturn("Dashboard locked manually.");
});

backBtn.addEventListener("click", () => {
  window.location.href = "index.html";
});

if (checkAccess()) {
  renderDashboard();
}
