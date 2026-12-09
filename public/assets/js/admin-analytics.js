(function () {
  const STUDENT_SHEETS = {
    bokakhat: {
      label: "Bokakhat Jatiya Bidyalay",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS_sE3_xu9yygPS3kMtL8jxfoMxNBrgE9Jva8uPf3AJsvgR1nY1wd_GGVF-1dG4A7oQiJzr3J1VSfV2/pub?gid=913320722&single=true&output=csv"
    },
    brahmaputra: {
      label: "Brahmaputra Jatiya Bidyalay",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRnsSrQcl2zaBoUJmEMCt-nfXb9cOySewd8NJVOrx3T2LZmcXLIVjNeawXx60wjqMw6xH5pBwfGeMFE/pub?gid=1463196399&single=true&output=csv"
    },
    mohuramukh: {
      label: "Mohuramukh Jatiya Bidyalaya",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0porGZNVIhGUQQgzSOmXvii8_hRA-PsWXJ5SiuL7i427xAK3qFglB9oZjpp12HgQlA1zOF2hwWCT2/pub?gid=0&single=true&output=csv"
    }
  };

  const BALANCE_SHEETS = {
    publication: "https://docs.google.com/spreadsheets/d/e/2PACX-1vSEMP0tPq4jNhfqauOrlsD2gdV88zFaPR76YiTUuX3ygtSqZrfD1JKlpzgamIM1vtHmGJywRoVFea3V/pub?gid=0&single=true&output=csv",
    amarPathar: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRk9uGPXJ5Sk1xwwncu-fINcadotK6k00ZIb-LgqP3v-UwQeTrMz3zTMgTX6I4AC-CGsLazpMXOAfr0/pub?gid=1878695735&single=true&output=csv"
  };

  const $ = (id) => document.getElementById(id);
  let isSuperAdmin = false;
  let activeSchool = "";
  let adminToken = "";
  let dashboardFilters = { school: "", from: "", to: "" };
  let latestSchoolData = null;
  let latestFinancialData = null;

  function compact(value) {
    return String(value || "").replace(/^\uFEFF/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const character = text[i];
      const next = text[i + 1];
      if (character === '"') {
        if (quoted && next === '"') { field += '"'; i += 1; }
        else quoted = !quoted;
      } else if (character === "," && !quoted) { row.push(field.trim()); field = ""; }
      else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && next === "\n") i += 1;
        row.push(field.trim());
        if (row.some(Boolean)) rows.push(row);
        row = []; field = "";
      } else field += character;
    }
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function amount(value) {
    const numeric = Number(String(value || "").replace(/,/g, "").replace(/[^0-9.-]/g, ""));
    return Number.isFinite(numeric) ? numeric : 0;
  }

  function money(value) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value || 0);
  }

  function escapeHTML(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML;
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function dashboardSchoolKey(value) {
    const normalized = compact(value);
    if (!normalized) return "";
    return Object.keys(FINANCIAL_SCHOOL_LABELS).find((key) => key === normalized || compact(FINANCIAL_SCHOOL_LABELS[key]) === normalized) || normalized;
  }

  function dashboardRecordMatches(school, date) {
    if (dashboardFilters.school && dashboardSchoolKey(school) !== dashboardFilters.school) return false;
    const value = String(date || "").trim();
    if (!value || (!dashboardFilters.from && !dashboardFilters.to)) return true;
    const timestamp = Date.parse(value);
    if (Number.isNaN(timestamp)) return true;
    const day = new Date(timestamp).setHours(0, 0, 0, 0);
    if (dashboardFilters.from && day < new Date(`${dashboardFilters.from}T00:00:00`).getTime()) return false;
    if (dashboardFilters.to && day > new Date(`${dashboardFilters.to}T23:59:59`).getTime()) return false;
    return true;
  }

  function renderBarChart(id, entries, formatter) {
    const chart = $(id);
    if (!chart) return;
    const max = Math.max(...entries.map((entry) => entry.value), 0);
    chart.innerHTML = entries.length ? entries.map((entry) => {
      const width = max > 0 ? Math.max((entry.value / max) * 100, 2) : 0;
      return `<div class="admin-analytics-bar-row">
        <div class="admin-analytics-bar-label"><span>${escapeHTML(entry.label)}</span><strong>${escapeHTML(formatter(entry.value))}</strong></div>
        <div class="admin-analytics-bar-track"><span class="admin-analytics-bar-fill" style="width:${width}%"></span></div>
      </div>`;
    }).join("") : '<p class="admin-analytics-chart-empty">No data available.</p>';
  }

  function findColumn(headers, aliases) {
    const indexes = headers.map((header) => compact(header));
    return aliases.map((alias) => indexes.indexOf(alias)).find((index) => index >= 0) ?? -1;
  }

  function studentRows(rows) {
    if (!rows.length) return [];
    const headers = rows[0];
    const nameIndex = findColumn(headers, ["NAME", "STUDENTNAME", "FULLNAME"]);
    const classIndex = findColumn(headers, ["CLASS", "CLASSNAME"]);
    const idIndex = findColumn(headers, ["STUDENTID"]);
    return rows.slice(1).map((row) => ({
      name: nameIndex >= 0 ? String(row[nameIndex] || "").trim() : "",
      studentId: idIndex >= 0 ? String(row[idIndex] || "").trim() : "",
      className: classIndex >= 0 ? String(row[classIndex] || "").trim() : ""
    })).filter((row) => row.name || row.studentId || row.className);
  }

  function balanceTotal(rows) {
    if (!rows.length) return 0;
    const headers = rows[0].map(compact);
    const balanceIndex = headers.indexOf("BALANCE");
    if (balanceIndex < 0) return 0;
    return rows.slice(1).reduce((total, row) => total + amount(row[balanceIndex]), 0);
  }

  function addCount(map, key, value) {
    const label = String(key || "Unknown").trim() || "Unknown";
    map.set(label, (map.get(label) || 0) + value);
  }

  function collectionMonth(value) {
    const text = String(value || "").trim();
    const match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (match) return `${match[1]}-${String(match[2]).padStart(2, "0")}`;
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? "Unknown" : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function renderFeeCollection(applications, payments) {
    const verified = [];
    (applications || []).forEach((record) => {
      if (String(record["Payment Status"] || "").toUpperCase() !== "VERIFIED / PAID") return;
      const date = record["Verification Date"] || record["Application Date"];
      if (!dashboardRecordMatches(record["School Name"], date)) return;
      verified.push({ amount: amount(record["Admission Fee"]), school: record["School Name"], className: record["Admission Class"], date, method: record["Payment Method"] });
    });
    (payments || []).forEach((record) => {
      if (String(record["Payment Status"] || "").toUpperCase() !== "VERIFIED / PAID") return;
      const date = record["Verification Date"] || record["Submitted At"];
      if (!dashboardRecordMatches(record["School Name"] || record["School Key"], date)) return;
      verified.push({ amount: amount(record.Amount), school: record["School Name"], className: record.Class, date, method: record["Payment Method"] });
    });
    const totals = { school: new Map(), className: new Map(), month: new Map(), mode: new Map() };
    verified.forEach((record) => {
      if (!(record.amount > 0)) return;
      addCount(totals.school, record.school, record.amount);
      addCount(totals.className, record.className, record.amount);
      addCount(totals.month, collectionMonth(record.date), record.amount);
      addCount(totals.mode, /cash/i.test(String(record.method || "")) ? "Cash" : "Online", record.amount);
    });
    setText("analytics-fee-total", money(verified.reduce((sum, record) => sum + (record.amount > 0 ? record.amount : 0), 0)));
    const entries = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
    renderBarChart("analytics-fee-school", entries(totals.school), money);
    renderBarChart("analytics-fee-class", entries(totals.className), money);
    renderBarChart("analytics-fee-month", entries(totals.month).sort((a, b) => a.label.localeCompare(b.label)), money);
    renderBarChart("analytics-fee-mode", entries(totals.mode), money);
  }

  const FINANCIAL_SCHOOL_LABELS = {
    bokakhat: "Bokakhat Jatiya Bidyalaya",
    brahmaputra: "Brahmaputra Jatiya Bidyalaya",
    mohuramukh: "Mohuramukh Jatiya Bidyalaya",
    computer: "Computer Education Center",
    chitrakala: "Bokakhat Chitrakala Bidyalay",
    sangeet: "Sangeet Kala Academy",
    kabya: "Prayas Kabya Kanon"
  };

  function financialNumber(value) {
    return Number(String(value == null ? "" : value).replace(/,/g, "").replace(/[^0-9.-]/g, "")) || 0;
  }

  function financialMonth(value) {
    const text = String(value || "").trim();
    const match = text.match(/^(\d{4})[-/](\d{1,2})/);
    if (match) return `${match[1]}-${String(match[2]).padStart(2, "0")}`;
    return collectionMonth(text);
  }

  function addFinancialCollection(collection, amountValue, school, className, date) {
    const value = financialNumber(amountValue);
    if (value <= 0) return;
    const schoolLabel = FINANCIAL_SCHOOL_LABELS[school] || String(school || "Unknown");
    const classLabel = String(className || "Unknown").trim() || "Unknown";
    const monthLabel = financialMonth(date);
    addCount(collection.school, schoolLabel, value);
    addCount(collection.className, classLabel, value);
    addCount(collection.month, monthLabel, value);
    collection.total += value;
  }

  function tradingFinancials(response) {
    const orders = response && Array.isArray(response.orders) ? response.orders : [];
    const paidOrders = orders.filter((order) => {
      const paymentStatus = String(order[17] || "").trim().toUpperCase();
      const requestStatus = String(order[18] || "").trim().toUpperCase();
      return paymentStatus === "VERIFIED / PAID" && requestStatus !== "CANCELLED";
    });
    const sales = paidOrders.reduce((sum, order) => sum + financialNumber(order[13]), 0);
    const expenses = (response && Array.isArray(response.ledger) ? response.ledger : [])
      .filter((entry) => String(entry[3] || "").trim() === "supplier-charge")
      .reduce((sum, entry) => sum + financialNumber(entry[6]), 0);
    return { sales, orders: paidOrders.length, expenses, profit: sales - expenses };
  }

  function renderFinancialDashboard(data) {
    const collection = { total: 0, school: new Map(), className: new Map(), month: new Map() };
    const feeApplications = data.admissions && data.admissions.applications || [];
    feeApplications.forEach((record) => {
      if (String(record["Payment Status"] || "").toUpperCase() !== "VERIFIED / PAID") return;
      const schoolKey = Object.keys(FINANCIAL_SCHOOL_LABELS).find((key) => FINANCIAL_SCHOOL_LABELS[key] === record["School Name"]) || record["School Name"];
      if (!dashboardRecordMatches(schoolKey, record["Verification Date"] || record["Application Date"])) return;
      addFinancialCollection(collection, record["Admission Fee"], schoolKey, record["Admission Class"], record["Verification Date"] || record["Application Date"]);
    });
    (data.admissions && data.admissions.payments || []).forEach((record) => {
      if (String(record["Payment Status"] || "").toUpperCase() !== "VERIFIED / PAID") return;
      const schoolKey = Object.keys(FINANCIAL_SCHOOL_LABELS).find((key) => FINANCIAL_SCHOOL_LABELS[key] === record["School Name"]) || record["School Key"];
      if (!dashboardRecordMatches(schoolKey, record["Verification Date"] || record["Fee Period"])) return;
      addFinancialCollection(collection, record.Amount, schoolKey, record.Class, record["Verification Date"] || record["Fee Period"]);
    });

    const cashSources = [
      ["computer", data.computer], ["chitrakala", data.chitrakala],
      ["sangeet", data.sangeet], ["kabya", data.kabya]
    ];
    cashSources.forEach(([schoolKey, response]) => {
      (response && response.payments || []).forEach((record) => {
        const status = String(record[9] || "APPROVED").toUpperCase();
        if (status && !["APPROVED", "VERIFIED / PAID"].includes(status)) return;
        const classIndex = schoolKey === "chitrakala" ? 4 : 3;
        const amountIndex = schoolKey === "chitrakala" ? 7 : 6;
        const dateIndex = schoolKey === "chitrakala" ? 8 : 7;
        if (!dashboardRecordMatches(schoolKey, record[dateIndex] || record[5])) return;
        addFinancialCollection(collection, record[amountIndex], schoolKey, record[classIndex], record[dateIndex] || record[5]);
      });
    });

    const amar = !dashboardFilters.school || dashboardFilters.school === "amar-pathar" ? tradingFinancials(data.amarPathar) : { sales: 0, orders: 0, expenses: 0, profit: 0 };
    const bookRally = !dashboardFilters.school || dashboardFilters.school === "book-rally" ? tradingFinancials(data.bookRally) : { sales: 0, orders: 0, expenses: 0, profit: 0 };
    const publications = !dashboardFilters.school || dashboardFilters.school === "publications" ? tradingFinancials(data.publications) : { sales: 0, orders: 0, expenses: 0, profit: 0 };
    const totalSales = amar.sales + bookRally.sales + publications.sales;
    const totalExpenses = amar.expenses + bookRally.expenses + publications.expenses;
    const totalCollection = collection.total + totalSales;

    setText("financial-total-collection", money(totalCollection));
    setText("financial-total-expense", money(totalExpenses));
    setText("financial-net-profit", money(totalCollection - totalExpenses));
    renderBarChart("financial-school-collections", [...collection.school.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value), money);
    renderBarChart("financial-month-collections", [...collection.month.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => a.label.localeCompare(b.label)), money);
    renderBarChart("financial-class-collections", [...collection.className.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value), money);

    [["amar", amar], ["book-rally", bookRally], ["publications", publications]].forEach(([prefix, summary]) => {
      setText(`${prefix}-financial-sales`, money(summary.sales));
      setText(`${prefix}-financial-orders`, summary.orders.toLocaleString("en-IN"));
      setText(`${prefix}-financial-expense`, money(summary.expenses));
      setText(`${prefix}-financial-profit`, money(summary.profit));
    });
    const requests = data.publications && data.publications.printRequests || [];
    setText("book-rally-writer-publications", requests.length.toLocaleString("en-IN"));
    setText("book-rally-approved-publications", requests.filter((request) => String(request[10] || "").toUpperCase() === "APPROVED").length.toLocaleString("en-IN"));
  }

  async function loadFinancialDashboard() {
    if (!isSuperAdmin || !adminToken) return;
    setText("analytics-financial-status", "Loading collections, sales and recorded expenses...");
    const request = (action) => window.PACNativeForms.request(action, { token: adminToken }).catch(() => null);
    const [admissions, chitrakala, computer, sangeet, kabya, bookRally, amarPathar, publications] = await Promise.all([
      Promise.all([request("listApplications"), request("listFeePayments")]).then(([applications, payments]) => ({
        applications: applications && applications.applications || [],
        payments: payments && payments.payments || []
      })),
      request("chitrakalaAdminRecords"), request("computerAdminRecords"), request("sangeetAdminRecords"), request("kabyaAdminRecords"),
      request("bookRallyRecords"), request("amarPatharRecords"), request("publicationsRecords")
    ]);
    latestFinancialData = { admissions, chitrakala, computer, sangeet, kabya, bookRally, amarPathar, publications };
    renderFinancialDashboard(latestFinancialData);
    setText("analytics-financial-status", `Updated ${new Date().toLocaleString("en-IN")}. Expenses include recorded supplier charges.`);
  }

  async function loadFeeCollection() {
    if (!isSuperAdmin || !adminToken || !window.PACNativeForms) return;
    try {
      const [applications, payments] = await Promise.all([
        window.PACNativeForms.request("listApplications", { token: adminToken }),
        window.PACNativeForms.request("listFeePayments", { token: adminToken })
      ]);
      renderFeeCollection(applications.applications || [], payments.payments || []);
    } catch (error) {
      setText("analytics-fee-total", "Unavailable");
      ["analytics-fee-school", "analytics-fee-class", "analytics-fee-month", "analytics-fee-mode"].forEach((id) => {
        const chart = $(id);
        if (chart) chart.innerHTML = `<p class="admin-analytics-chart-empty">${escapeHTML(error.message || "Unable to load verified fee collection.")}</p>`;
      });
    }
  }

  function renderAnalytics(schoolData, publicationBalance, amarBalance) {
    const visibleSchoolData = dashboardFilters.school && STUDENT_SHEETS[dashboardFilters.school]
      ? Object.fromEntries(Object.entries(schoolData).filter(([key]) => key === dashboardFilters.school))
      : schoolData;
    const allStudents = Object.values(visibleSchoolData).flatMap((entry) => entry.rows);
    const classCounts = new Map();
    let selectedCount = 0;

    allStudents.forEach((row) => {
      const className = row.className.trim();
      if (!className) return;
      selectedCount += 1;
      classCounts.set(className, (classCounts.get(className) || 0) + 1);
    });

    setText("analytics-total-students", allStudents.length.toLocaleString("en-IN"));
    setText("analytics-school-count", Object.values(visibleSchoolData).filter((entry) => !entry.error).length.toString());
    setText("analytics-class-selected", selectedCount.toLocaleString("en-IN"));
    setText("analytics-class-groups", classCounts.size.toLocaleString("en-IN"));
    setText("analytics-publication-balance", money(publicationBalance));
    setText("analytics-amar-balance", money(amarBalance));
    setText("analytics-fee-total", "Loading…");

    renderBarChart("analytics-school-chart", Object.entries(visibleSchoolData).map(([key, entry]) => ({
      label: STUDENT_SHEETS[key].label,
      value: entry.rows.length
    })), (value) => value.toLocaleString("en-IN"));
    renderBarChart("analytics-balance-chart", [
      { label: "Publication Balance", value: publicationBalance },
      { label: "Amar Pathar Balance", value: amarBalance }
    ], money);

    const schoolBody = $("analytics-school-results");
    const schoolEntries = Object.entries(visibleSchoolData);
    schoolBody.innerHTML = schoolEntries.map(([key, entry]) => {
      const counts = new Map();
      entry.rows.forEach((row) => { if (row.className) counts.set(row.className, (counts.get(row.className) || 0) + 1); });
      const topClass = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      return `<tr><td>${escapeHTML(STUDENT_SHEETS[key].label)}</td><td>${entry.rows.length}</td><td>${entry.rows.filter((row) => row.className).length}</td><td>${escapeHTML(topClass ? `${topClass[0]} (${topClass[1]})` : "—")}</td></tr>`;
    }).join("");

    const classBody = $("analytics-class-results");
    const classEntries = [...classCounts.entries()].sort((a, b) => b[1] - a[1]);
    classBody.innerHTML = classEntries.length ? classEntries.map(([className, count]) => `<tr><td>${escapeHTML(className)}</td><td>${count}</td><td>${selectedCount ? `${((count / selectedCount) * 100).toFixed(1)}%` : "0%"}</td></tr>`).join("") : '<tr><td colspan="3">No class data found.</td></tr>';
  }

  function exportDashboardCSV() {
    const rows = [["Dashboard", "Metric", "Value"]];
    document.querySelectorAll("#admin-analytics-section .admin-analytics-card").forEach((card) => {
      const values = [...card.querySelectorAll("span, strong")].map((element) => element.textContent.trim());
      if (values.length >= 2) rows.push(["KPI", values[0], values[1]]);
    });
    document.querySelectorAll("#admin-analytics-section table").forEach((table) => {
      const heading = table.closest(".admin-analytics-panel")?.querySelector("h3")?.textContent.trim() || "Table";
      table.querySelectorAll("tr").forEach((row) => rows.push([heading, ...[...row.cells].map((cell) => cell.textContent.trim())]));
    });
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `prayas-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function loadAnalytics() {
    if (!isSuperAdmin && !activeSchool) return;
    setText("admin-analytics-status", "Loading current student register…");
    const sources = isSuperAdmin ? Object.entries(STUDENT_SHEETS) : Object.entries(STUDENT_SHEETS).filter(([key]) => key === activeSchool);
    const entries = await Promise.all(sources.map(async ([key, source]) => {
      try {
        const response = await fetch(source.url, { cache: "no-store" });
        if (!response.ok) throw new Error("Unable to load register");
        return [key, { rows: studentRows(parseCSV(await response.text())) }];
      } catch (error) {
        return [key, { rows: [], error: error.message }];
      }
    }));
    const balances = isSuperAdmin ? await Promise.all(Object.values(BALANCE_SHEETS).map(async (url) => {
      try {
        const response = await fetch(url, { cache: "no-store" });
        return response.ok ? balanceTotal(parseCSV(await response.text())) : 0;
      } catch (error) { return 0; }
    })) : [0, 0];
    const schoolData = Object.fromEntries(entries);
    latestSchoolData = { schoolData, publicationBalance: balances[0], amarBalance: balances[1] };
    if (isSuperAdmin) renderAnalytics(schoolData, balances[0], balances[1]);
    else renderSchoolDashboard(schoolData[activeSchool]?.rows || []);
    setText("admin-analytics-status", `Updated ${new Date().toLocaleString("en-IN")}.`);
  }

  function renderSchoolDashboard(rows) {
    const counts = new Map();
    rows.forEach((row) => { if (row.className) counts.set(row.className, (counts.get(row.className) || 0) + 1); });
    const selected = [...counts.values()].reduce((sum, value) => sum + value, 0);
    setText("analytics-total-students", rows.length.toLocaleString("en-IN"));
    setText("analytics-total-note", "In your student register");
    setText("analytics-school-count", "—");
    setText("analytics-class-selected", selected.toLocaleString("en-IN"));
    setText("analytics-class-groups", counts.size.toLocaleString("en-IN"));
    setText("analytics-publication-balance", "—");
    setText("analytics-amar-balance", "—");
    renderBarChart("analytics-school-chart", [...counts.entries()].map(([label, value]) => ({ label, value })), (value) => value.toLocaleString("en-IN"));
    const balanceChart = $("analytics-balance-chart");
    if (balanceChart) balanceChart.innerHTML = '<p class="admin-analytics-chart-empty">Class enrollment for your register.</p>';
    const schoolBody = $("analytics-school-results");
    if (schoolBody) schoolBody.innerHTML = `<tr><td colspan="3">${rows.length.toLocaleString("en-IN")} students · ${selected.toLocaleString("en-IN")} assigned to a class</td></tr>`;
    const classBody = $("analytics-class-results");
    const classEntries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (classBody) classBody.innerHTML = classEntries.length ? classEntries.map(([name, count]) => `<tr><td>${escapeHTML(name)}</td><td>${count}</td><td>${selected ? `${((count / selected) * 100).toFixed(1)}%` : "0%"}</td></tr>`).join("") : '<tr><td colspan="3">No class data found.</td></tr>';
  }

  function show(admin) {
    isSuperAdmin = admin?.role === "superadmin";
    activeSchool = isSuperAdmin ? "" : String(admin?.school || "").toLowerCase();
    const section = $("admin-analytics-section");
    if (!section) return;
    const enabled = isSuperAdmin || Object.prototype.hasOwnProperty.call(STUDENT_SHEETS, activeSchool);
    section.hidden = !enabled;
    section.setAttribute("aria-hidden", String(!enabled));
    document.querySelectorAll("[data-superadmin-analytics]").forEach((element) => { element.hidden = !isSuperAdmin; });
    const schoolColumn = $("analytics-school-column");
    if (schoolColumn) schoolColumn.hidden = !isSuperAdmin;
    setText("admin-analytics-eyebrow", isSuperAdmin ? "Super Admin" : "School Admin");
    setText("admin-analytics-title", isSuperAdmin ? "Student & Balance Analytics" : "School Dashboard");
    setText("admin-analytics-school-count-label", isSuperAdmin ? "Schools Reporting" : "Class Groups");
    setText("admin-analytics-school-count-note", isSuperAdmin ? "Student registers loaded" : "Classes in your register");
    setText("admin-analytics-chart-title", isSuperAdmin ? "Students by School" : "Students by Class");
    setText("admin-analytics-table-title", isSuperAdmin ? "School-wise Enrollment" : "Enrollment Summary");
    setText("analytics-total-note", isSuperAdmin ? "Across all schools" : "In your student register");
    if (enabled) loadAnalytics();
    if (isSuperAdmin) {
      loadFeeCollection();
      loadFinancialDashboard();
    }
  }

  function init() {
    const refresh = $("admin-analytics-refresh");
    if (!refresh) return;
    const filterForm = $("admin-dashboard-filters");
    const reset = $("admin-dashboard-reset");
    const exportButton = $("admin-dashboard-export");
    filterForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      dashboardFilters = {
        school: $("admin-dashboard-school")?.value || "",
        from: $("admin-dashboard-from")?.value || "",
        to: $("admin-dashboard-to")?.value || ""
      };
      if (dashboardFilters.from && dashboardFilters.to && dashboardFilters.from > dashboardFilters.to) {
        setText("admin-dashboard-filter-status", "From date must be before To date.");
        return;
      }
      if (latestSchoolData) renderAnalytics(latestSchoolData.schoolData, latestSchoolData.publicationBalance, latestSchoolData.amarBalance);
      if (latestFinancialData) renderFinancialDashboard(latestFinancialData);
      if (isSuperAdmin) {
        loadFeeCollection();
        setText("admin-dashboard-filter-status", "Filters applied.");
      }
    });
    reset?.addEventListener("click", () => {
      ["admin-dashboard-school", "admin-dashboard-from", "admin-dashboard-to"].forEach((id) => { if ($(id)) $(id).value = ""; });
      dashboardFilters = { school: "", from: "", to: "" };
      if (latestSchoolData) renderAnalytics(latestSchoolData.schoolData, latestSchoolData.publicationBalance, latestSchoolData.amarBalance);
      if (latestFinancialData) renderFinancialDashboard(latestFinancialData);
      if (isSuperAdmin) loadFeeCollection();
      setText("admin-dashboard-filter-status", "Showing all data.");
    });
    exportButton?.addEventListener("click", exportDashboardCSV);
    document.querySelectorAll('a[href="#admin-analytics-section"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        const section = $("admin-analytics-section");
        if (!section) return;
        event.preventDefault();
        const target = section.hidden ? $("applied-students-section") : section;
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    refresh.addEventListener("click", () => {
      loadAnalytics();
      if (isSuperAdmin) {
        loadFeeCollection();
        loadFinancialDashboard();
      }
    });
    document.addEventListener("prayas:admin-login", (event) => show(event.detail));
    document.addEventListener("prayas:secure-admin-session", (event) => {
      adminToken = event.detail?.token || "";
      show(event.detail?.user || null);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
