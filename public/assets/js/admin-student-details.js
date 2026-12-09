(function () {
  const STUDENT_DETAILS_SHEETS = {
    bokakhat: {
      label: "Bokakhat Jatiya Bidyalay",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS_sE3_xu9yygPS3kMtL8jxfoMxNBrgE9Jva8uPf3AJsvgR1nY1wd_GGVF-1dG4A7oQiJzr3J1VSfV2/pub?gid=913320722&single=true&output=csv"
    },
    brahmaputra: {
      label: "Brahmaputra Jatiya Bidyalay",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRnsSrQcl2zaBoUJmEMCt-nfXb9cOySewd8NJVOrx3T2LZmcXLIVjNeawXx60wjqMw6xH5pBwfGeMFE/pub?gid=1463196399&single=true&output=csv"
    },
    mohuramukh: {
      label: "Mohuramukh Jatiya Bidyalay",
      url: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0porGZNVIhGUQQgzSOmXvii8_hRA-PsWXJ5SiuL7i427xAK3qFglB9oZjpp12HgQlA1zOF2hwWCT2/pub?gid=0&single=true&output=csv"
    }
  };

  const FIELD_ALIASES = {
    admissionDate: ["ADMISSIONDATE"],
    studentId: ["STUDENTID"],
    name: ["NAME", "STUDENTNAME", "FULLNAME"],
    fatherName: ["FATHERNAME", "FATHER", "FATHERSNAME", "FATHERFULLNAME"],
    motherName: ["MOTHERNAME"],
    phoneNumber: ["PHONENUMBER", "PHONE", "MOBILE"],
    email: ["EMAIL"],
    className: ["CLASS", "CLASSNAME"],
    section: ["SECTION", "CLASSSECTION"],
    rollNumber: ["ROLLNUMBER", "ROLLNO", "ROLL"],
    dateOfBirth: ["DATEOFBIRTH", "DOB"],
    gender: ["GENDER"],
    caste: ["CASTE", "CATEGORY"],
    address: ["ADDRESS"],
    aadharNumber: ["AADHARNUMBER", "AADHAARNUMBER"]
  };

  const EXPORT_COLUMNS = [
    { key: "admissionDate", label: "Admission Date" },
    { key: "studentId", label: "Student ID" },
    { key: "name", label: "Name" },
    { key: "fatherName", label: "Father Name" },
    { key: "motherName", label: "Mother Name" },
    { key: "phoneNumber", label: "Phone Number" },
    { key: "email", label: "Email" },
    { key: "className", label: "Class" },
    { key: "section", label: "Section" },
    { key: "rollNumber", label: "Roll Number" },
    { key: "dateOfBirth", label: "Date of Birth" },
    { key: "gender", label: "Gender" },
    { key: "caste", label: "Caste" },
    { key: "address", label: "Address" },
    { key: "aadharNumber", label: "Aadhar Number" }
  ];

  let currentAdmin = null;
  let fieldIndexes = {};
  let studentRows = [];
  let filteredRows = [];

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML;
  }

  function compactHeader(value) {
    return String(value || "").replace(/^\uFEFF/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function parseCSV(csvText) {
    const rows = [];
    let row = [];
    let field = "";
    let insideQuotes = false;

    for (let index = 0; index < csvText.length; index += 1) {
      const character = csvText[index];
      const nextCharacter = csvText[index + 1];

      if (character === '"') {
        if (insideQuotes && nextCharacter === '"') {
          field += '"';
          index += 1;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (character === "," && !insideQuotes) {
        row.push(field.trim());
        field = "";
      } else if ((character === "\n" || character === "\r") && !insideQuotes) {
        if (character === "\r" && nextCharacter === "\n") index += 1;
        row.push(field.trim());
        if (row.some((cell) => cell)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += character;
      }
    }

    row.push(field.trim());
    if (row.some((cell) => cell)) rows.push(row);
    return rows;
  }

  function mapFields(headers) {
    const headerMap = {};
    headers.forEach((header, index) => {
      headerMap[compactHeader(header)] = index;
    });

    fieldIndexes = {};
    Object.keys(FIELD_ALIASES).forEach((fieldName) => {
      const match = FIELD_ALIASES[fieldName].find((alias) => Object.prototype.hasOwnProperty.call(headerMap, alias));
      fieldIndexes[fieldName] = match ? headerMap[match] : -1;
    });
  }

  function getCell(row, fieldName) {
    const index = fieldIndexes[fieldName];
    if (index === undefined || index < 0) return "";
    return String(row[index] || "").trim();
  }

  function shapeRow(row) {
    return {
      admissionDate: getCell(row, "admissionDate"),
      studentId: getCell(row, "studentId"),
      name: getCell(row, "name"),
      fatherName: getCell(row, "fatherName"),
      motherName: getCell(row, "motherName"),
      phoneNumber: getCell(row, "phoneNumber"),
      email: getCell(row, "email"),
      className: getCell(row, "className"),
      section: getCell(row, "section"),
      rollNumber: getCell(row, "rollNumber"),
      dateOfBirth: getCell(row, "dateOfBirth"),
      gender: getCell(row, "gender"),
      caste: getCell(row, "caste"),
      address: getCell(row, "address"),
      aadharNumber: getCell(row, "aadharNumber")
    };
  }

  function setStatus(message, type) {
    const status = $("admin-student-status");
    if (!status) return;
    status.textContent = message;
    status.className = `admin-student-status${type ? ` ${type}` : ""}`;
  }

  function setCount(count) {
    const countEl = $("admin-student-record-count");
    if (countEl) countEl.textContent = `${count} ${count === 1 ? "record" : "records"}`;
  }

  function renderRows(rows) {
    const body = $("admin-student-results");
    if (!body) return;

    filteredRows = rows.slice();
    setCount(rows.length);

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="15" class="admin-student-empty">No matching student details found.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((row) => `
      <tr>
        <td>${escapeHTML(row.admissionDate || "-")}</td>
        <td>${escapeHTML(row.studentId || "-")}</td>
        <td>${escapeHTML(row.name || "-")}${row.isPrayasStudent ? ' <span class="prayas-student-badge"><span class="prayas-student-dot" aria-hidden="true"></span>Prayas Student</span>' : ''}</td>
        <td>${escapeHTML(row.fatherName || "-")}</td>
        <td>${escapeHTML(row.motherName || "-")}</td>
        <td>${escapeHTML(row.phoneNumber || "-")}</td>
        <td>${escapeHTML(row.email || "-")}</td>
        <td>${escapeHTML(row.className || "-")}</td>
        <td>${escapeHTML(row.section || "-")}</td>
        <td>${escapeHTML(row.rollNumber || "-")}</td>
        <td>${escapeHTML(row.dateOfBirth || "-")}</td>
        <td>${escapeHTML(row.gender || "-")}</td>
        <td>${escapeHTML(row.caste || "-")}</td>
        <td>${escapeHTML(row.address || "-")}</td>
        <td>${escapeHTML(row.aadharNumber || "-")}</td>
      </tr>
    `).join("");
  }

  function normalize(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function matches(value, filter) {
    const normalizedFilter = normalize(filter);
    if (!normalizedFilter) return true;
    return normalize(value).includes(normalizedFilter);
  }

  function filterRows() {
    const nameFilter = $("admin-student-name")?.value || "";
    const classFilter = $("admin-student-class")?.value || "";
    const casteFilter = $("admin-student-caste")?.value || "";
    const results = studentRows.filter((row) => (
      matches(row.name, nameFilter) &&
      matches(row.className, classFilter) &&
      matches(row.caste, casteFilter) &&
      Array.from(document.querySelectorAll('.student-detail-column-filter')).every((input) => matches(row[input.dataset.filterKey], input.value))
    ));

    renderRows(results);
    setStatus("Search complete.", "success");
  }

  function getSelectedSource() {
    const selectedSchool = $("admin-student-school")?.value || "bokakhat";
    return {
      key: STUDENT_DETAILS_SHEETS[selectedSchool] ? selectedSchool : "bokakhat",
      source: STUDENT_DETAILS_SHEETS[selectedSchool] || STUDENT_DETAILS_SHEETS.bokakhat
    };
  }

  function initializeColumnFilters() {
    const headers = document.querySelectorAll('.admin-student-table thead th');
    EXPORT_COLUMNS.forEach((column, index) => {
      const header = headers[index];
      if (!header) return;
      const label = column.label;
      const heading = document.createElement('div');
      heading.className = 'admin-table-heading';
      const text = document.createElement('span');
      text.textContent = label;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'admin-table-filter-toggle';
      button.dataset.filterTarget = `student-detail-filter-${column.key}`;
      button.setAttribute('aria-label', `Filter by ${label}`);
      button.setAttribute('aria-expanded', 'false');
      const icon = document.createElement('i');
      icon.className = 'fas fa-filter';
      icon.setAttribute('aria-hidden', 'true');
      button.appendChild(icon);
      const input = document.createElement('input');
      input.type = 'search';
      input.id = button.dataset.filterTarget;
      input.className = 'admin-table-column-filter student-detail-column-filter';
      input.dataset.filterKey = column.key;
      input.placeholder = `Filter ${label.toLowerCase()}`;
      input.setAttribute('aria-label', `Filter by ${label}`);
      input.hidden = true;
      heading.append(text, button);
      header.replaceChildren(heading, input);
      button.addEventListener('click', () => {
        input.hidden = !input.hidden;
        button.setAttribute('aria-expanded', String(!input.hidden));
        if (!input.hidden) input.focus();
        filterRows();
      });
      input.addEventListener('input', filterRows);
    });
  }

  async function loadStudentDetails() {
    if (!currentAdmin) {
      hideSection();
      return;
    }

    const { source } = getSelectedSource();
    studentRows = [];
    filteredRows = [];
    setCount(0);
    setStatus(currentAdmin.role === "superadmin" ? `Loading ${source.label} student details...` : "Loading student details...");
    $("admin-student-results").innerHTML = '<tr><td colspan="15" class="admin-student-empty">Loading student details...</td></tr>';

    try {
      const response = await fetch(source.url, { cache: "no-store" });
      if (!response.ok) throw new Error("Student details could not be loaded.");

      const rows = parseCSV(await response.text());
      if (!rows.length) throw new Error("Student details sheet has no headers.");

      mapFields(rows[0]);
      studentRows = rows.slice(1).map(shapeRow);
      const secureAdminToken = window.PACNativeForms && window.PACNativeForms.getAdminSessionToken();
      if (secureAdminToken && window.PACNativeForms) {
        try {
          const assignmentData = await window.PACNativeForms.request('listStudents', { token: secureAdminToken, school: getSelectedSource().key });
          const assignmentRows = assignmentData.students || [];
          studentRows = studentRows.map((student) => {
            const assignment = assignmentRows.find((record) => (student.studentId && record.studentId === student.studentId) || (
              normalize(record.name) === normalize(student.name) && normalize(record.fatherName) === normalize(student.fatherName) &&
              normalize(record.dateOfBirth) === normalize(student.dateOfBirth)
            ));
            return assignment ? {
              ...student,
              className: assignment.className || student.className,
              rollNumber: assignment.rollNumber || student.rollNumber,
              section: assignment.section || student.section,
              isPrayasStudent: Boolean(assignment.isPrayasStudent)
            } : student;
          });
        } catch (assignmentError) {
          console.warn('Secure student assignments are unavailable in this admin session:', assignmentError);
        }
      }
      filterRows();
      setStatus(currentAdmin.role === "superadmin" ? `Loaded ${studentRows.length} ${source.label} student records.` : `Loaded ${studentRows.length} student records.`, "success");
    } catch (error) {
      studentRows = [];
      filteredRows = [];
      renderRows([]);
      setStatus(error.message || "Unable to load student details.", "error");
    }
  }

  function populateSchoolSelect() {
    const schoolSelect = $("admin-student-school");
    if (!schoolSelect || !currentAdmin) return;

    const allowedSchool = currentAdmin.role !== "superadmin" ? currentAdmin.school : "";
    const schools = Object.entries(STUDENT_DETAILS_SHEETS).filter(([schoolKey]) => !allowedSchool || schoolKey === allowedSchool);
    schoolSelect.innerHTML = schools.map(([schoolKey, source]) => (
      `<option value="${escapeHTML(schoolKey)}">${escapeHTML(source.label)}</option>`
    )).join("");
    schoolSelect.value = allowedSchool || "bokakhat";
    schoolSelect.disabled = Boolean(allowedSchool);
    schoolSelect.closest(".admin-student-field").hidden = Boolean(allowedSchool);
  }

  function csvEscape(value) {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function downloadCSV() {
    if (!filteredRows.length) {
      setStatus("No filtered student details to download.", "error");
      return;
    }

    const { key } = getSelectedSource();
    const headers = EXPORT_COLUMNS.map((column) => column.label);
    const rows = filteredRows.map((row) => EXPORT_COLUMNS.map((column) => row[column.key] || ""));
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    link.href = URL.createObjectURL(blob);
    link.download = `${currentAdmin.role === "superadmin" ? `${key}-` : ""}student-details-${date}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    setStatus(`Downloaded ${filteredRows.length} filtered student records.`, "success");
  }

  function showSection(admin) {
    const section = $("admin-student-details-section");
    const message = $("admin-student-access-message");
    if (!section || !admin || !["superadmin", "school-admin"].includes(admin.role)) return;

    currentAdmin = admin;
    section.hidden = false;
    section.setAttribute("aria-hidden", "false");
    if (message) message.textContent = `Logged in as ${admin.displayName}. Student details are available below.`;
    populateSchoolSelect();
    loadStudentDetails();
  }

  function hideSection() {
    const section = $("admin-student-details-section");
    if (section) {
      section.hidden = true;
      section.setAttribute("aria-hidden", "true");
    }
    currentAdmin = null;
    studentRows = [];
    filteredRows = [];
    document.querySelectorAll('.student-detail-column-filter').forEach((input) => { input.value = ''; input.hidden = true; });
    document.querySelectorAll('.student-detail-column-filter').forEach((input) => {
      const button = document.querySelector(`[data-filter-target="${input.id}"]`);
      if (button) button.setAttribute('aria-expanded', 'false');
    });
    setCount(0);
    setStatus("Student details are locked.");
    const body = $("admin-student-results");
    if (body) body.innerHTML = '<tr><td colspan="15" class="admin-student-empty">Login as an admin to view student details.</td></tr>';
  }

  function init() {
    const section = $("admin-student-details-section");
    const form = $("admin-student-filter-form");
    const schoolSelect = $("admin-student-school");
    const clearButton = $("admin-student-clear");
    const reloadButton = $("admin-student-reload");
    const downloadButton = $("admin-student-download");
    if (!section || !form || !schoolSelect || !clearButton || !reloadButton || !downloadButton) return;

    initializeColumnFilters();
    hideSection();

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      filterRows();
    });

    schoolSelect.addEventListener("change", loadStudentDetails);
    clearButton.addEventListener("click", () => {
      ["admin-student-name", "admin-student-class", "admin-student-caste"].forEach((id) => {
        const input = $(id);
        if (input) input.value = "";
      });
      document.querySelectorAll('.student-detail-column-filter').forEach((input) => { input.value = ''; input.hidden = true; });
      document.querySelectorAll('.student-detail-column-filter').forEach((input) => {
        const button = document.querySelector(`[data-filter-target="${input.id}"]`);
        if (button) button.setAttribute('aria-expanded', 'false');
      });
      filterRows();
      setStatus("Filters cleared.");
    });
    reloadButton.addEventListener("click", loadStudentDetails);
    downloadButton.addEventListener("click", downloadCSV);

    document.addEventListener("prayas:admin-login", (event) => {
      showSection(event.detail);
    });
    document.addEventListener("prayas:secure-admin-session", (event) => {
      if (event.detail && event.detail.user) showSection(event.detail.user);
      else hideSection();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
