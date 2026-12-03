const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTQvEWGbxPuu0kLUlqMhJTxUca_XTEaGO_vtnADLBvbLrBvIzdJ9yzL2URnnWgl0j3mwPRfPD4PHAZQ/pub?gid=0&single=true&output=csv";

const state = {
  rows: [],
  feeTypes: [],
  selectedFeeType: "",
  selectedClass: "",
  selectedAmount: ""
};

const elements = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  initializeCashForms();
  initializeFeeTable();
  initializeFeePage();
});

function cacheElements() {
  elements.feeType = document.getElementById("feeType");
  elements.classType = document.getElementById("classType");
  elements.amountDisplay = document.getElementById("amountDisplay");
  elements.feeActions = document.getElementById("feeActions");
  elements.admissionBtn = document.getElementById("admissionBtn");
  elements.payBtn = document.getElementById("payBtn");
  elements.feeStatus = document.getElementById("feeStatus");
  elements.feeSheetTable = document.getElementById("feeSheetTable");
  elements.selectedClass = document.getElementById("selectedClass");
  elements.selectedFeeType = document.getElementById("selectedFeeType");
  elements.feeAmount = document.getElementById("feeAmount");
}

function bindEvents() {
  elements.feeType.addEventListener("change", handleFeeTypeChange);
  elements.classType.addEventListener("change", handleClassChange);
  elements.admissionBtn.addEventListener("click", handleAdmissionClick);
  elements.payBtn.addEventListener("click", handlePaymentClick);
}

async function initializeFeePage() {
  setStatus("Loading payment options...", "loading");
  resetSelections();

  try {
    const rows = await loadFeeRows();
    applyRows(rows);
    setStatus("Payment options loaded. Select a fee type to continue.", "success");
  } catch (error) {
    console.error("Chitrakala payment options could not be loaded:", error);
    clearFeeData();
    setStatus(`Payment options unavailable: ${error.message || "Please contact the site administrator."}`, "error");
  }
}

async function initializeFeeTable() {
  try {
    const response = await fetch(SHEET_CSV_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`Sheet request failed with status ${response.status}.`);
    const table = parseCSV(await response.text());
    if (table.length < 2) throw new Error("Sheet is empty or missing data rows.");
    renderFeeTable(normalizeSheetRows(table));
  } catch (error) {
    console.error("Chitrakala fee sheet could not be loaded:", error);
    elements.feeSheetTable.textContent = "Unable to load the fee structure. Use the published fee sheet link below.";
  }
}

async function loadFeeRows() {
  const result = await window.PACNativeForms.request("chitrakalaFees", {});
  const select = document.getElementById("chitrakala-student-class");
  select.replaceChildren(new Option("Select class", ""));
  return result.classes.map((item) => {
    select.add(new Option(item.className, item.className));
    return { className: item.className, fees: {
      monthly: item.monthlyFee == null ? "" : String(item.monthlyFee),
      admission: item.admissionFee == null ? "" : String(item.admissionFee)
    } };
  });
}

function applyRows(rows) {
  state.rows = rows;
  state.feeTypes = extractFeeTypes(rows);

  renderFeeTypeOptions();
  elements.feeType.disabled = state.feeTypes.length === 0;
  elements.feeType.innerHTML = state.feeTypes.length
    ? '<option value="">-- Select Fee Type --</option>' + state.feeTypes.map((type) => optionHTML(type.key, type.label)).join("")
    : '<option value="">No fee types available</option>';

  const monthlyFee = state.feeTypes.find((type) =>
    type.label.toLowerCase().includes("monthly")
  );

  if (monthlyFee) {
    elements.feeType.value = monthlyFee.key;
    handleFeeTypeChange();
  }
}

function clearFeeData() {
  state.rows = [];
  state.feeTypes = [];
  state.selectedFeeType = "";
  state.selectedClass = "";
  state.selectedAmount = "";

  elements.feeType.disabled = true;
  elements.feeType.innerHTML = '<option value="">Fee data unavailable</option>';
  elements.classType.disabled = true;
  elements.classType.innerHTML = '<option value="">-- Select Class --</option>';
  document.getElementById("chitrakala-student-class").replaceChildren(new Option("Classes unavailable", ""));
  hideAmountAndPayment();
}

function normalizeSheetRows(table) {
  const headers = table[0].map((header) => header.trim());
  const classIndex = headers.findIndex((header) => normalizeKey(header) === "class");

  if (classIndex === -1) {
    throw new Error('Sheet must include a "Class" column.');
  }

  const feeColumns = headers
    .map((header, index) => ({ label: header, key: normalizeKey(header), index }))
    .filter((column) => column.index !== classIndex && column.key);

  if (!feeColumns.some((column) => column.key === "monthly") ||
      !feeColumns.some((column) => column.key === "admission")) {
    throw new Error('Sheet must include "Monthly Fee" and "Admission Fee" columns.');
  }

  const rows = table.slice(1).map((row) => {
    const className = (row[classIndex] || "").trim();
    const fees = {};

    feeColumns.forEach((column) => {
      fees[column.key] = (row[column.index] || "").trim();
    });

    return { className, fees };
  }).filter((row) => row.className);

  if (rows.length === 0) {
    throw new Error("No valid class rows found in sheet.");
  }

  return rows;
}

function extractFeeTypes(rows) {
  const feeMap = new Map();

  rows.forEach((row) => {
    Object.keys(row.fees).forEach((key) => {
      if (!feeMap.has(key)) {
        feeMap.set(key, labelFromKey(key));
      }
    });
  });

  return Array.from(feeMap, ([key, label]) => ({ key, label }));
}

function renderFeeTypeOptions() {
  elements.feeType.innerHTML = '<option value="">-- Select Fee Type --</option>';
  state.feeTypes.forEach((feeType) => {
    elements.feeType.insertAdjacentHTML("beforeend", optionHTML(feeType.key, feeType.label));
  });
}

function renderClassOptions(feeTypeKey) {
  const availableRows = state.rows.filter((row) => hasValidAmount(row.fees[feeTypeKey]));

  elements.classType.innerHTML = '<option value="">-- Select Class --</option>';

  availableRows.forEach((row) => {
    elements.classType.insertAdjacentHTML("beforeend", optionHTML(row.className, row.className));
  });

  elements.classType.disabled = availableRows.length === 0;

  if (availableRows.length === 0) {
    elements.classType.innerHTML = '<option value="">No classes available</option>';
    setStatus("No classes have an amount for the selected fee type.", "error");
  }
}

function renderFeeTable(rows) {
  const feeTypes = extractFeeTypes(rows);
  if (rows.length === 0 || feeTypes.length === 0) {
    elements.feeSheetTable.innerHTML = '<p class="error-message">No fee data available.</p>';
    return;
  }

  const headerCells = [
    "<th>Class</th>",
    ...feeTypes.map((feeType) => `<th>${escapeHTML(feeType.label)}</th>`)
  ].join("");

  const bodyRows = rows.map((row) => {
    const feeCells = feeTypes.map((feeType) => {
      const value = row.fees[feeType.key];
      return `<td>${escapeHTML(formatAmount(value))}</td>`;
    }).join("");

    return `<tr><td>${escapeHTML(row.className)}</td>${feeCells}</tr>`;
  }).join("");

  elements.feeSheetTable.innerHTML = `
    <table class="fee-sheet-table">
      <thead><tr>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

function handleFeeTypeChange() {
  document.getElementById("chitrakala-admission").hidden = true;
  state.selectedFeeType = elements.feeType.value;
  state.selectedClass = "";
  state.selectedAmount = "";

  hideAmountAndPayment();

  if (!state.selectedFeeType) {
    elements.classType.disabled = true;
    elements.classType.innerHTML = '<option value="">-- Select Class --</option>';
    setStatus("Select a fee type to load available classes.", "success");
    return;
  }

  renderClassOptions(state.selectedFeeType);
  setStatus("Class list loaded. Select a class to view the amount.", "success");
}

function handleClassChange() {
  document.getElementById("chitrakala-admission").hidden = true;
  state.selectedClass = elements.classType.value;
  state.selectedAmount = "";
  hideAmountAndPayment();

  if (!state.selectedFeeType || !state.selectedClass) {
    return;
  }

  const row = state.rows.find((item) => item.className === state.selectedClass);
  const amount = row ? row.fees[state.selectedFeeType] : "";

  if (!hasValidAmount(amount)) {
    setStatus("Amount is not available for this selection.", "error");
    return;
  }

  state.selectedAmount = amount;
  showAmountAndPayment();
  setStatus("Amount found. You can proceed to payment.", "success");
}

function showAmountAndPayment() {
  const feeTypeLabel = getFeeTypeLabel(state.selectedFeeType);
  const isAdmissionFee = feeTypeLabel.toLowerCase().includes("admission");

  elements.selectedClass.textContent = `Class: ${state.selectedClass}`;
  elements.selectedFeeType.textContent = `Type: ${feeTypeLabel}`;
  elements.feeAmount.textContent = formatAmount(state.selectedAmount);

  elements.amountDisplay.hidden = false;
  elements.feeActions.hidden = false;
  elements.admissionBtn.hidden = !isAdmissionFee;
  elements.payBtn.hidden = isAdmissionFee;
  elements.payBtn.disabled = false;
}

function hideAmountAndPayment() {
  elements.amountDisplay.hidden = true;
  elements.feeActions.hidden = true;
  elements.admissionBtn.hidden = true;
  elements.payBtn.hidden = true;
  elements.selectedClass.textContent = "";
  elements.selectedFeeType.textContent = "";
  elements.feeAmount.textContent = "";
}

function handleAdmissionClick() {
  if (!hasSelection()) return;
  document.getElementById("chitrakala-admission-selection").textContent =
    `Class: ${state.selectedClass} · Admission fee: ${formatAmount(state.selectedAmount)} · Cash`;
  const section = document.getElementById("chitrakala-admission");
  section.hidden = false;
  section.scrollIntoView({ behavior: "smooth", block: "start" });
}

function handlePaymentClick() {
  if (!hasSelection()) return;
  document.getElementById("chitrakala-student-class").value = state.selectedClass;
  document.getElementById("chitrakala-student").scrollIntoView({ behavior: "smooth", block: "start" });
}

function initializeCashForms() {
  const admissionForm = document.getElementById("chitrakala-admission-form");
  const admissionStatus = document.getElementById("chitrakala-admission-status");
  const lookup = document.getElementById("chitrakala-lookup-form");
  const studentStatus = document.getElementById("chitrakala-student-status");
  const dashboard = document.getElementById("chitrakala-dashboard");
  const paymentForm = document.getElementById("chitrakala-payment-form");
  const classSelect = document.getElementById("chitrakala-student-class");
  const roll = document.getElementById("chitrakala-roll");
  const type = document.getElementById("chitrakala-payment-type");
  const periodSelect = document.getElementById("chitrakala-payment-period");
  let student = null;
  let dues = [];

  function renderPeriods() {
    periodSelect.replaceChildren(new Option("Select period", ""));
    dues.filter((due) => due.feeType === type.value && (due.status === "DUE" || due.status === "UPCOMING")).forEach((due) => {
      periodSelect.add(new Option(`${due.period} · ${formatAmount(due.amount)} · ${due.status}`, due.period));
    });
  }

  function submissionId(key) {
    let id = sessionStorage.getItem(key);
    if (!id) {
      if (!window.crypto || !window.crypto.getRandomValues) throw new Error("Secure random IDs are unavailable.");
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  async function loadStudent() {
    dashboard.hidden = true;
    student = null;
    studentStatus.textContent = "Loading student payments...";
    const className = classSelect.value;
    const rollNumber = roll.value.trim();
    const result = await window.PACNativeForms.request("chitrakalaStudentDashboard", { className, rollNumber });
    if (classSelect.value !== className || roll.value.trim() !== rollNumber) throw new Error("Student selection changed. Search again.");
    student = result.student;
    document.getElementById("chitrakala-student-name").textContent =
      `${student.name} · Class ${student.className} · Roll ${student.rollNumber}`;
    dues = result.dues;
    document.getElementById("chitrakala-outstanding").textContent = `Outstanding due: ${formatAmount(result.outstanding)} (December–November school year)`;
    const duesBody = document.getElementById("chitrakala-dues");
    duesBody.replaceChildren();
    dues.forEach((due) => {
      const row = duesBody.insertRow();
      [due.feeType, due.period, formatAmount(due.amount), due.status].forEach((value) => { row.insertCell().textContent = value; });
    });
    if (!dues.length) {
      const cell = duesBody.insertRow().insertCell();
      cell.colSpan = 4;
      cell.textContent = "No fees are configured.";
    }
    renderPeriods();
    const history = document.getElementById("chitrakala-history");
    history.replaceChildren();
    result.history.forEach((payment) => {
      const row = history.insertRow();
      [payment.feeType, payment.period, formatAmount(payment.amount), payment.paidAt, payment.receipt].forEach((value) => {
        row.insertCell().textContent = value || "—";
      });
    });
    if (!result.history.length) {
      const cell = history.insertRow().insertCell();
      cell.colSpan = 5;
      cell.textContent = "No verified payments yet.";
    }
    document.getElementById("chitrakala-pending").textContent = result.pending.length
      ? "Pending cash payments: " + result.pending.map((item) => `${item.feeType} ${item.period}`).join(", ")
      : "No pending cash payments.";
    dashboard.hidden = false;
    studentStatus.textContent = "Only approved payments are shown in history.";
  }

  admissionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!hasSelection() || state.selectedFeeType !== "admission") {
      admissionStatus.textContent = "Select an admission fee and class first.";
      return;
    }
    const button = admissionForm.querySelector('button[type="submit"]');
    const key = "prayas-chitrakala-admission-draft";
    button.disabled = true;
    try {
      const data = new FormData(admissionForm);
      const result = await window.PACNativeForms.request("chitrakalaSubmitAdmission", {
        submissionId: submissionId(key), className: state.selectedClass,
        fullName: data.get("fullName"), phone: data.get("phone")
      });
      sessionStorage.removeItem(key);
      admissionForm.style.display = "none";
      const section = document.getElementById("chitrakala-admission");
      admissionStatus.innerHTML = "";
      const heading = document.createElement("h3");
      heading.textContent = "Application submitted";
      const details = document.createElement("p");
      details.textContent = `Application ${result.applicationId}: ${result.status}. Pay cash at Chitrakala for review.`;
      const closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.textContent = "Close";
      closeButton.className = "pay-btn";
      closeButton.addEventListener("click", () => {
        section.hidden = true;
      });
      admissionStatus.append(heading, details, closeButton);
    } catch (error) {
      admissionStatus.textContent = error.message;
    } finally { button.disabled = false; }
  });

  lookup.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = lookup.querySelector('button[type="submit"]');
    button.disabled = true;
    try { await loadStudent(); } catch (error) { studentStatus.textContent = error.message; }
    finally { button.disabled = false; }
  });
  [classSelect, roll].forEach((field) => field.addEventListener("input", () => {
    student = null;
    dashboard.hidden = true;
  }));
  type.addEventListener("change", renderPeriods);
  paymentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!student) return;
    const period = periodSelect.value;
    const key = `prayas-chitrakala-payment:${student.className}:${student.rollNumber}:${type.value}:${period}`;
    const button = paymentForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await window.PACNativeForms.request("chitrakalaSubmitPayment", {
        submissionId: submissionId(key), className: student.className, rollNumber: student.rollNumber,
        feeType: type.value, period: period
      });
      sessionStorage.removeItem(key);
      await loadStudent();
      studentStatus.textContent = `Payment ${result.paymentId}: ${result.status}. Pay cash at Chitrakala for review.`;
    } catch (error) {
      studentStatus.textContent = error.message;
    } finally { button.disabled = false; }
  });
}

function hasSelection() {
  if (!state.selectedClass || !state.selectedFeeType || !state.selectedAmount) {
    setStatus("Please select fee type and class before payment.", "error");
    return false;
  }
  return true;
}

function resetSelections() {
  elements.feeType.disabled = true;
  elements.feeType.innerHTML = '<option value="">Loading fee types...</option>';
  elements.classType.disabled = true;
  elements.classType.innerHTML = '<option value="">-- Select Class --</option>';
  hideAmountAndPayment();
}

function setStatus(message, type) {
  elements.feeStatus.textContent = message;
  elements.feeStatus.classList.remove("success", "error");

  if (type === "success") elements.feeStatus.classList.add("success");
  if (type === "error") elements.feeStatus.classList.add("error");
}

function parseCSV(csvText) {
  const rows = [];
  let row = [];
  let field = "";
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        field += '"';
        i += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
      continue;
    }

    if (char === "," && !insideQuotes) {
      row.push(field);
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !insideQuotes) {
      if (char === "\r" && nextChar === "\n") i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
      continue;
    }

    field += char;
  }

  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);

  return rows;
}

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s*fee\s*/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function labelFromKey(key) {
  return key
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ") + " Fee";
}

function getFeeTypeLabel(key) {
  const feeType = state.feeTypes.find((item) => item.key === key);
  return feeType ? feeType.label : labelFromKey(key);
}

function hasValidAmount(amount) {
  const value = String(amount || "").trim().toLowerCase();
  return Boolean(value && value !== "n/a" && value !== "na" && value !== "-");
}

function formatAmount(amount) {
  const value = String(amount || "").trim();

  if (!hasValidAmount(value)) {
    return "N/A";
  }

  if (/^(rs\.?|₹)/i.test(value)) {
    return value;
  }

  return `₹${value}`;
}

function optionHTML(value, label) {
  return `<option value="${escapeHTML(value)}">${escapeHTML(label)}</option>`;
}

function escapeHTML(value) {
  const div = document.createElement("div");
  div.textContent = String(value ?? "");
  return div.innerHTML;
}
