const adminForm = document.getElementById("admin-form");
const adminPassword = document.getElementById("admin-password");
const adminMessage = document.getElementById("admin-message");
const lockDashboardBtn = document.getElementById("lock-dashboard-btn");
const protectedPanels = Array.from(document.querySelectorAll(".protected-panel"));
const bookingForm = document.getElementById("booking-form");
const bookingRows = document.getElementById("booking-rows");
const bookingMessage = document.getElementById("booking-message");
const searchInput = document.getElementById("search");
const uploadFileInput = document.getElementById("upload-file");
const trackingQueryInput = document.getElementById("tracking-query");
const trackingRows = document.getElementById("tracking-rows");
const trackingConfirmBtn = document.getElementById("tracking-confirm-btn");
const trackingMessage = document.getElementById("tracking-message");
const shipmentIdInput = document.getElementById("shipment-id");
const dateInput = document.getElementById("date");
const statShipments = document.getElementById("stat-shipments");
const statRevenue = document.getElementById("stat-revenue");
const statProfit = document.getElementById("stat-profit");
const statPending = document.getElementById("stat-pending");
const statusBreakdown = document.getElementById("status-breakdown");
const paymentBreakdown = document.getElementById("payment-breakdown");
const stepItems = Array.from(document.querySelectorAll(".step-item"));
const stepElementsByName = new Map(
  stepItems.map((element) => [element.getAttribute("data-step"), element])
);

const sequentialFieldOrder = [
  "client",
  "origin",
  "destination",
  "cargo",
  "weight",
  "rate",
  "payment",
  "status",
  "operational-cost"
];
const enterRevealOrder = ["date", ...sequentialFieldOrder];
const DASHBOARD_UNLOCK_KEY = "gps_dashboard_unlock_until";

let bookingCount = 1;
const bookings = [];
let revealedStepCount = 0;
const pendingTrackingUpdates = new Map();
function formatAmount(amount) {
  return Number(amount).toLocaleString("en-US");
}

function parseNumber(value) {
  if (typeof value === "number") {
    return value;
  }
  const normalized = String(value ?? "").replace(/,/g, "").trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isPaidPayment(payment) {
  return String(payment || "").trim().toLowerCase() === "paid";
}

function isPendingPayment(payment) {
  const normalized = String(payment || "").trim().toLowerCase();
  return normalized === "pending" || normalized === "unpaid";
}

function saveBookingsToDatabase() {
  localStorage.setItem("gps_bookings_db", JSON.stringify(bookings));
}

function lockDashboard(reasonText) {
  localStorage.removeItem(DASHBOARD_UNLOCK_KEY);
  adminMessage.textContent = reasonText || "Dashboard locked.";
}

function unlockDashboard() {
  const unlockUntil = Date.now() + 60000;
  localStorage.setItem(DASHBOARD_UNLOCK_KEY, String(unlockUntil));
  adminMessage.textContent = "Dashboard unlocked. Opening analytics page...";
  window.location.href = "dashboard.html";
}

function loadBookingsFromDatabase() {
  const raw = localStorage.getItem("gps_bookings_db");
  if (!raw) {
    return false;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return false;
    }
    bookings.length = 0;
    parsed.forEach((row) => bookings.push(row));
    return true;
  } catch (_error) {
    return false;
  }
}

function nextShipmentId() {
  return `GPS-${String(bookingCount).padStart(3, "0")}`;
}

function setDefaultDate() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  dateInput.value = `${yyyy}-${mm}-${dd}`;
}

function hasValue(fieldId) {
  const element = document.getElementById(fieldId);
  if (!element) {
    return false;
  }
  return element.value.trim() !== "";
}

function setStepVisible(stepName, visible) {
  const element = stepElementsByName.get(stepName);
  if (!element) {
    return;
  }
  element.classList.toggle("is-visible", visible);
}

function applyRevealedSteps() {
  sequentialFieldOrder.forEach((fieldId, index) => {
    setStepVisible(fieldId, index < revealedStepCount);
  });
  setStepVisible("add-button", revealedStepCount >= sequentialFieldOrder.length);
}

function resetRevealFlow() {
  revealedStepCount = 0;
  applyRevealedSteps();
}

function revealNextStepFromField(fieldId) {
  const currentIndex = enterRevealOrder.indexOf(fieldId);
  if (currentIndex === -1 || currentIndex !== revealedStepCount) {
    return;
  }
  if (!hasValue(fieldId)) {
    return;
  }

  revealedStepCount += 1;
  applyRevealedSteps();

  const nextFieldId = enterRevealOrder[revealedStepCount];
  if (!nextFieldId) {
    const addButton = bookingForm.querySelector(".add-btn");
    if (addButton instanceof HTMLElement) {
      addButton.focus();
    }
    return;
  }

  const nextField = document.getElementById(nextFieldId);
  if (nextField instanceof HTMLElement) {
    nextField.focus();
  }
}

function renderRows(list) {
  bookingRows.innerHTML = "";
  if (!list.length) {
    bookingRows.innerHTML = `<tr><td colspan="12">No bookings found.</td></tr>`;
    return;
  }

  list.forEach((booking) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${booking.id}</td>
      <td>${booking.date}</td>
      <td>${booking.client}</td>
      <td>${booking.origin}</td>
      <td>${booking.destination}</td>
      <td><span class="badge ${booking.statusClass}">${booking.status}</span></td>
      <td>${booking.payment}</td>
      <td>${booking.weight}</td>
      <td>${formatAmount(booking.total)}</td>
      <td>${formatAmount(booking.profit)}</td>
      <td><button class="pdf-btn" type="button">PDF</button></td>
      <td><button class="delete-btn" type="button" data-id="${booking.id}">X</button></td>
    `;
    bookingRows.appendChild(tr);
  });
}

function renderBreakdown(container, entries) {
  container.innerHTML = "";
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

function renderDashboardStats() {
  if (!statShipments || !statRevenue || !statProfit || !statPending || !statusBreakdown || !paymentBreakdown) {
    return;
  }

  const totalShipments = bookings.length;
  const totalRevenue = bookings.reduce((sum, booking) => (
    isPaidPayment(booking.payment) ? sum + parseNumber(booking.total) : sum
  ), 0);
  const totalProfit = bookings.reduce((sum, booking) => (
    isPaidPayment(booking.payment) ? sum + parseNumber(booking.profit) : sum
  ), 0);
  const pendingPayments = bookings.reduce((sum, booking) => (
    isPendingPayment(booking.payment)
      ? sum + parseNumber(booking.total) + parseNumber(booking.operationalCost)
      : sum
  ), 0);

  statShipments.textContent = formatAmount(totalShipments);
  statRevenue.textContent = formatAmount(totalRevenue);
  statProfit.textContent = formatAmount(totalProfit);
  statPending.textContent = formatAmount(pendingPayments);

  const statusCounts = new Map();
  const paymentCounts = new Map();
  bookings.forEach((booking) => {
    const status = booking.status || "N/A";
    const payment = booking.payment || "N/A";
    statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    paymentCounts.set(payment, (paymentCounts.get(payment) || 0) + 1);
  });

  renderBreakdown(statusBreakdown, [...statusCounts.entries()]);
  renderBreakdown(paymentBreakdown, [...paymentCounts.entries()]);
}

function renderTrackingRows(list) {
  trackingRows.innerHTML = "";
  if (!list.length) {
    trackingRows.innerHTML = `<tr><td colspan="11">No matching shipments found.</td></tr>`;
    return;
  }

  list.forEach((booking) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${booking.id}</td>
      <td>${booking.date || "-"}</td>
      <td>${booking.client || "-"}</td>
      <td>${booking.origin || "-"}</td>
      <td>${booking.destination || "-"}</td>
      <td>${booking.cargo || "-"}</td>
      <td>
        <select class="tracking-select tracking-payment" data-id="${booking.id}">
          <option ${booking.payment === "Paid" ? "selected" : ""}>Paid</option>
          <option ${booking.payment === "Pending" ? "selected" : ""}>Pending</option>
          <option ${booking.payment === "Unpaid" ? "selected" : ""}>Unpaid</option>
        </select>
      </td>
      <td>
        <select class="tracking-select tracking-status" data-id="${booking.id}">
          <option ${booking.status === "Ready" ? "selected" : ""}>Ready</option>
          <option ${booking.status === "In Transit" ? "selected" : ""}>In Transit</option>
          <option ${booking.status === "Delivered" ? "selected" : ""}>Delivered</option>
        </select>
      </td>
      <td>${booking.weight || 0}</td>
      <td>${formatAmount(booking.total || 0)}</td>
      <td>${formatAmount(booking.profit || 0)}</td>
    `;
    trackingRows.appendChild(row);
  });
}

function refreshTrackingResults() {
  const query = (trackingQueryInput?.value || "").trim().toLowerCase();
  if (!query) {
    trackingRows.innerHTML = `<tr><td colspan="11">Enter a value to track shipment.</td></tr>`;
    return;
  }
  const filtered = bookings.filter((booking) =>
    [booking.id, booking.client, booking.phone]
      .map((item) => String(item || "").toLowerCase())
      .some((value) => value.includes(query))
  );
  renderTrackingRows(filtered);
}

function refreshTable(query = "") {
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? bookings.filter((b) =>
      [b.id, b.client, b.origin, b.destination, b.status, b.payment]
        .join(" ")
        .toLowerCase()
        .includes(normalized)
    )
    : bookings;
  renderRows(filtered);
  renderDashboardStats();
  refreshTrackingResults();
}

function statusToClass(status) {
  if (status === "Ready") {
    return "status-ready";
  }
  if (status === "In Transit") {
    return "status-transit";
  }
  if (status === "Delivered") {
    return "status-delivered";
  }
  return "status-ready";
}

function loadBookingsFromSheetRows(rows) {
  bookings.length = 0;

  rows.forEach((row) => {
    const id = String(row["Shipment ID"] ?? "").trim();
    if (!id) {
      return;
    }
    const total = parseNumber(row["Total Cost ($)"]);
    const operationalCost = parseNumber(row["Operational Cost ($)"]);
    const providedProfit = parseNumber(row["Profit ($)"]);
    const operationalCostStored = parseNumber(row["Operational Cost ($)"]);
    const profit = providedProfit || (total - operationalCost);
    const weight = parseNumber(row["Weight (kg)"]);
    const status = String(row["Delivery Status"] ?? "N/A").trim() || "N/A";
    const payment = String(row["Payment Status"] ?? "N/A").trim() || "N/A";

    bookings.push({
      id: id,
      date: String(row["Date"] ?? "").trim(),
      client: String(row["Client Name"] ?? "").trim(),
      phone: String(row["Phone Number"] ?? row["Phone"] ?? "").trim(),
      origin: String(row["Origin"] ?? row[" Origin"] ?? "").trim(),
      destination: String(row["Destination"] ?? "").trim(),
      cargo: String(row["Cargo Type"] ?? "").trim(),
      weight: weight,
      total: total,
      profit: profit,
      operationalCost: operationalCostStored || operationalCost,
      status: status,
      statusClass: statusToClass(status),
      payment: payment
    });
  });

  const numericIds = bookings
    .map((booking) => {
      const match = booking.id.match(/(\d+)$/);
      return match ? Number(match[1]) : 0;
    })
    .filter((id) => Number.isFinite(id));
  bookingCount = numericIds.length ? Math.max(...numericIds) + 1 : 1;
  shipmentIdInput.value = nextShipmentId();
  refreshTable(searchInput.value);
  saveBookingsToDatabase();
}

function normalizeSheetRows(rows) {
  return rows.map((row) => {
    const normalized = {};
    Object.keys(row).forEach((key) => {
      normalized[String(key).trim()] = row[key];
    });
    return normalized;
  });
}

function loadExcelFile(file) {
  const reader = new FileReader();
  reader.onload = (event) => {
    const data = event.target?.result;
    if (!data || typeof XLSX === "undefined") {
      bookingMessage.textContent = "Could not read Excel file.";
      return;
    }

    const workbook = XLSX.read(data, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
    const normalizedRows = normalizeSheetRows(rows);

    loadBookingsFromSheetRows(normalizedRows);
    bookingMessage.textContent = `Loaded ${bookings.length} rows from ${sheetName}.`;
  };
  reader.readAsArrayBuffer(file);
}

adminForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (adminPassword.value === "gps123") {
    unlockDashboard();
  } else {
    adminMessage.textContent = "Invalid master password.";
  }
});

lockDashboardBtn?.addEventListener("click", () => {
  lockDashboard("Dashboard locked manually.");
});

bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!bookingForm.checkValidity()) {
    bookingMessage.textContent = "Please fill all booking fields.";
    bookingForm.reportValidity();
    return;
  }

  const rate = Number(document.getElementById("rate").value);
  const weight = Number(document.getElementById("weight").value);
  const cost = Number(document.getElementById("operational-cost").value);
  const total = rate * weight;
  const profit = total - cost;
  const status = document.getElementById("status").value;
  const statusClass =
    status === "Ready" ? "status-ready" : status === "In Transit" ? "status-transit" : "status-delivered";

  bookings.push({
    id: shipmentIdInput.value,
    date: document.getElementById("date").value,
    client: document.getElementById("client").value,
    phone: "",
    origin: document.getElementById("origin").value,
    destination: document.getElementById("destination").value,
    cargo: document.getElementById("cargo").value,
    weight: weight,
    total: total,
    profit: profit,
    operationalCost: cost,
    status: status,
    statusClass: statusClass,
    payment: document.getElementById("payment").value
  });

  bookingCount += 1;
  bookingForm.reset();
  shipmentIdInput.value = nextShipmentId();
  setDefaultDate();
  resetRevealFlow();
  bookingMessage.textContent = "Booking added.";
  refreshTable(searchInput.value);
  saveBookingsToDatabase();
});

bookingRows.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  const deleteBtn = target.closest(".delete-btn");
  if (!deleteBtn) {
    return;
  }

  const id = deleteBtn.getAttribute("data-id");
  const index = bookings.findIndex((b) => b.id === id);
  if (index >= 0) {
    bookings.splice(index, 1);
    refreshTable(searchInput.value);
    bookingMessage.textContent = `Deleted booking ${id}.`;
    saveBookingsToDatabase();
  }
});

searchInput.addEventListener("input", () => {
  refreshTable(searchInput.value);
});

uploadFileInput?.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || !target.files || !target.files[0]) {
    return;
  }
  loadExcelFile(target.files[0]);
});

trackingQueryInput?.addEventListener("input", () => {
  refreshTrackingResults();
});

trackingRows.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) {
    return;
  }
  const shipmentId = target.getAttribute("data-id");
  if (!shipmentId) {
    return;
  }

  const paymentSelect = trackingRows.querySelector(`.tracking-payment[data-id="${shipmentId}"]`);
  const statusSelect = trackingRows.querySelector(`.tracking-status[data-id="${shipmentId}"]`);
  if (!(paymentSelect instanceof HTMLSelectElement) || !(statusSelect instanceof HTMLSelectElement)) {
    return;
  }

  pendingTrackingUpdates.set(shipmentId, {
    payment: paymentSelect.value,
    status: statusSelect.value
  });
  trackingMessage.textContent = `${pendingTrackingUpdates.size} change(s) pending confirmation.`;
});

trackingConfirmBtn?.addEventListener("click", () => {
  if (!pendingTrackingUpdates.size) {
    trackingMessage.textContent = "No pending changes to confirm.";
    return;
  }

  pendingTrackingUpdates.forEach((update, shipmentId) => {
    const booking = bookings.find((row) => row.id === shipmentId);
    if (!booking) {
      return;
    }
    booking.payment = update.payment;
    booking.status = update.status;
    booking.statusClass = statusToClass(update.status);
  });

  pendingTrackingUpdates.clear();
  saveBookingsToDatabase();
  refreshTable(searchInput.value);
  trackingMessage.textContent = "Shipment tracking updates confirmed and saved.";
  bookingMessage.textContent = "Booking data updated from tracking section.";
});

bookingForm.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") {
    return;
  }

  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  if (target.classList.contains("add-btn")) {
    return;
  }

  event.preventDefault();
  revealNextStepFromField(target.id);
});

shipmentIdInput.value = nextShipmentId();
setDefaultDate();
if (loadBookingsFromDatabase()) {
  const numericIds = bookings
    .map((booking) => {
      const match = String(booking.id || "").match(/(\d+)$/);
      return match ? Number(match[1]) : 0;
    })
    .filter((id) => Number.isFinite(id));
  bookingCount = numericIds.length ? Math.max(...numericIds) + 1 : bookingCount;
}
refreshTable(searchInput.value);
resetRevealFlow();
lockDashboard("Dashboard locked. Enter password to open All Bookings page.");
