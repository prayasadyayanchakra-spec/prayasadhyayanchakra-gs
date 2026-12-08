(function () {
  const MAX_FILE_SIZE = 15 * 1024 * 1024;
  const HEADERS = [
    "Transaction Date", "Value Date", "Description", "Reference / UTR",
    "Debit", "Credit", "Balance", "Account Holder Name", "IFSC",
    "Masked Account Number", "UPI ID", "Mode", "Branch"
  ];
  const SCHOOL_NAMES = {
    bokakhat: "Bokakhat Jatiya Bidyalaya",
    brahmaputra: "Brahmaputra Jatiya Bidyalaya",
    mohuramukh: "Mohuramukh Jatiya Bidyalaya",
    publications: "Prayas Publications"
  };
  let currentSession = null;
  let pendingUpload = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    const element = document.createElement("span");
    element.textContent = String(value || "");
    return element.innerHTML;
  }

  function setStatus(message, state) {
    const status = $("admin-statement-status");
    status.textContent = message;
    status.className = "admin-statement-status" + (state ? " " + state : "");
  }

  function setPreviewRows(rows) {
    $("admin-statement-results").innerHTML = rows.slice(0, 25).map((transaction) => `
      <tr>
        <td>${escapeHTML(transaction.transactionDate)}${transaction.transactionTime ? " " + escapeHTML(transaction.transactionTime) : ""}</td>
        <td>${escapeHTML(transaction.valueDate)}</td>
        <td>${escapeHTML(transaction.description)}</td>
        <td>${escapeHTML(transaction.reference)}</td>
        <td>${escapeHTML(transaction.debit)}</td>
        <td>${escapeHTML(transaction.credit)}</td>
        <td>${escapeHTML(transaction.balance)}</td>
        <td>${escapeHTML(transaction.payeeName)}</td>
        <td>${escapeHTML(transaction.ifsc)}</td>
        <td>${escapeHTML(transaction.maskedAccountNumber)}</td>
        <td>${escapeHTML(transaction.upiId)}</td>
        <td>${escapeHTML(transaction.mode)}</td>
        <td>${escapeHTML(transaction.branch)}</td>
      </tr>
    `).join("");
    $("admin-statement-count").textContent = rows.length + (rows.length === 1 ? " transaction" : " transactions");
    $("admin-statement-preview").hidden = false;
  }

  function clearPreview() {
    pendingUpload = null;
    $("admin-statement-preview").hidden = true;
    $("admin-statement-results").replaceChildren();
    $("admin-statement-save").disabled = true;
    $("admin-statement-save").hidden = false;
    $("admin-statement-master-link").hidden = true;
    $("admin-statement-master-link").removeAttribute("href");
  }

  function csvEscape(value) {
    const text = String(value === undefined || value === null ? "" : value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function transactionsToCsv(transactions) {
    return [HEADERS].concat(transactions.map((transaction) => [
      transaction.transactionDate,
      transaction.valueDate,
      transaction.description,
      transaction.reference,
      transaction.debit,
      transaction.credit,
      transaction.balance,
      transaction.payeeName,
      transaction.ifsc,
      transaction.maskedAccountNumber,
      transaction.upiId,
      transaction.mode,
      transaction.branch
    ])).map((row) => row.map(csvEscape).join(",")).join("\r\n");
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      const next = text[index + 1];
      if (character === '"') {
        if (quoted && next === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === "," && !quoted) {
        row.push(field.trim());
        field = "";
      } else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && next === "\n") index += 1;
        row.push(field.trim());
        if (row.some(Boolean)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += character;
      }
    }
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function compact(value) {
    return String(value || "").replace(/^\uFEFF/, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function findColumn(headers, aliases) {
    const normalized = headers.map(compact);
    for (const alias of aliases) {
      const index = normalized.indexOf(alias);
      if (index >= 0) return index;
    }
    return normalized.findIndex((header) => aliases.some((alias) => header.indexOf(alias) >= 0));
  }

  function rowsToTransactions(rows) {
    if (rows.length < 2) throw new Error("The statement contains no transaction rows.");
    const headers = rows[0];
    const indexes = {
      transactionDate: findColumn(headers, ["TRANSACTIONDATE", "POSTINGDATE", "POSTDATE", "DATE", "TXNDATE"]),
      valueDate: findColumn(headers, ["VALUEDATE", "VALUEDT"]),
      description: findColumn(headers, ["DESCRIPTION", "NARRATION", "PARTICULARS", "DETAILS"]),
      reference: findColumn(headers, ["UTRREFERENCENUMBER", "REFERENCENUMBER", "REFERENCENO", "UTR", "RRN", "TRANSACTIONID", "CHEQUENUMBER"]),
      debit: findColumn(headers, ["DEBITAMOUNT", "WITHDRAWAL", "DEBIT"]),
      credit: findColumn(headers, ["CREDITAMOUNT", "DEPOSIT", "CREDIT"]),
      amount: findColumn(headers, ["TRANSACTIONAMOUNT", "AMOUNT"]),
      balance: findColumn(headers, ["CLOSINGBALANCE", "RUNNINGBALANCE", "BALANCE"]),
      payeeName: findColumn(headers, ["ACCOUNTHOLDERNAME", "PAYEENAME", "ACCOUNTNAME", "NAME"]),
      ifsc: findColumn(headers, ["IFSCCODE", "IFSC"]),
      maskedAccountNumber: findColumn(headers, ["MASKEDACCOUNTNUMBER", "ACCOUNTNUMBER"]),
      upiId: findColumn(headers, ["UPIID", "VPA"]),
      mode: findColumn(headers, ["TRANSACTIONMODE", "PAYMENTMODE", "MODE"]),
      branch: findColumn(headers, ["BRANCH"])
    };
    const value = (row, key) => indexes[key] >= 0 ? row[indexes[key]] || "" : "";
    const timeIndex = headers.findIndex((header) => ["TRANSACTIONTIME", "TXNTIME", "POSTINGTIME", "TIME"].includes(compact(header)));
    const typeIndex = findColumn(headers, ["TRANSACTIONTYPE", "DRCR", "DEBITCREDIT", "TYPE"]);
    return rows.slice(1).filter((row) => row.some(Boolean)).map((row) => {
      let debit = value(row, "debit");
      let credit = value(row, "credit");
      if (!debit && !credit && value(row, "amount")) {
        const type = typeIndex >= 0 ? String(row[typeIndex] || "").toLowerCase() : "";
        if (type.indexOf("debit") >= 0 || type === "dr" || type === "withdrawal") debit = value(row, "amount");
        else credit = value(row, "amount");
      }
      return {
        transactionDate: value(row, "transactionDate"),
        transactionTime: timeIndex >= 0 ? row[timeIndex] || "" : "",
        valueDate: value(row, "valueDate"),
        description: value(row, "description"),
        reference: value(row, "reference"),
        debit: debit,
        credit: credit,
        balance: value(row, "balance"),
        payeeName: value(row, "payeeName"),
        ifsc: value(row, "ifsc"),
        maskedAccountNumber: value(row, "maskedAccountNumber"),
        upiId: value(row, "upiId"),
        mode: value(row, "mode"),
        branch: value(row, "branch")
      };
    });
  }

  function uploadId() {
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error("Secure random IDs are unavailable in this browser.");
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function extractStatement(file) {
    const extension = file.name.split(".").pop().toLowerCase();
    if (extension === "pdf") {
      if (!window.PrayasBankStatementPdf) throw new Error("The PDF reader could not be loaded.");
      const transactions = await window.PrayasBankStatementPdf.parsePdf(file);
      return { csv: transactionsToCsv(transactions), transactions: transactions };
    }
    if (extension === "csv") {
      const csv = await file.text();
      return { csv: csv, transactions: rowsToTransactions(parseCsv(csv)) };
    }
    if (extension === "xls" || extension === "xlsx") {
      if (!window.XLSX) throw new Error("The Excel reader could not be loaded. Refresh the page and try again.");
      const workbook = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) throw new Error("The workbook has no worksheets.");
      const csv = window.XLSX.utils.sheet_to_csv(workbook.Sheets[firstSheet], { blankrows: false });
      return { csv: csv, transactions: rowsToTransactions(parseCsv(csv)) };
    }
    throw new Error("Choose a PDF, CSV, XLS, or XLSX bank statement.");
  }

  async function readStatement(file) {
    clearPreview();
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      setStatus("The statement file must be 15 MB or smaller.", "error");
      return;
    }
    const button = $("admin-statement-save");
    button.disabled = true;
    setStatus("Reading statement and extracting transactions...");
    try {
      const parsed = await extractStatement(file);
      if (!parsed.transactions.length) throw new Error("No transactions were extracted from the statement.");
      pendingUpload = {
        statementId: uploadId(),
        statementCsv: parsed.csv,
        fileName: file.name,
        rowCount: parsed.transactions.length
      };
      setPreviewRows(parsed.transactions);
      button.disabled = false;
      setStatus("Found " + parsed.transactions.length + " rows. Review the preview before importing.", "success");
    } catch (error) {
      setStatus(error.message || "Unable to read the bank statement.", "error");
    }
  }

  function renderHistory(uploads) {
    const body = $("statement-upload-history");
    body.replaceChildren();
    if (!uploads.length) {
      const row = body.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 11;
      cell.textContent = "No statement uploads recorded.";
      return;
    }
    uploads.forEach((upload) => {
      const row = body.insertRow();
      [
        upload["Upload Date"], upload.School, upload["Bank Name"], upload["File Name"],
        upload["Total Transactions"], upload.Imported, upload.Duplicates, upload.Failed,
        upload["Processing Status"], upload.Errors
      ].forEach((value) => { row.insertCell().textContent = value || "—"; });
      const actionCell = row.insertCell();
      const button = document.createElement("button");
      button.type = "button";
      button.className = "applied-secondary";
      button.textContent = "Review errors";
      button.disabled = Number(upload.Failed) === 0;
      button.addEventListener("click", () => loadStatementErrors(upload["Statement ID"], upload["File Name"]));
      actionCell.appendChild(button);
    });
  }

  async function loadStatementErrors(statementId, fileName) {
    const container = $("statement-upload-errors");
    container.replaceChildren();
    const heading = document.createElement("h4");
    heading.textContent = "Extraction errors · " + fileName;
    container.appendChild(heading);
    try {
      const response = await window.PACNativeForms.request("listStatementErrors", {
        token: currentSession.token,
        statementId: statementId,
        school: $("admin-statement-school").value
      });
      const list = document.createElement("ul");
      (response.errors || []).forEach((error) => {
        const item = document.createElement("li");
        item.textContent = "Row " + error.rowNumber + ": " + error.message;
        list.appendChild(item);
      });
      if (!list.children.length) {
        const item = document.createElement("li");
        item.textContent = "No extraction errors were recorded.";
        list.appendChild(item);
      }
      container.appendChild(list);
    } catch (error) {
      const message = document.createElement("p");
      message.textContent = error.message || "Unable to load statement errors.";
      container.appendChild(message);
    }
  }

  async function loadHistory() {
    if (!currentSession) return;
    try {
      const response = await window.PACNativeForms.request("listStatementUploads", {
        token: currentSession.token,
        school: $("admin-statement-school").value
      });
      renderHistory(response.uploads || []);
    } catch (error) {
      setStatus(error.message || "Unable to load statement history.", "error");
    }
  }

  async function saveStatement(event) {
    event.preventDefault();
    if (!currentSession || !pendingUpload) {
      setStatus("Sign in, choose a statement, and review its transactions before importing.", "error");
      return;
    }
    const school = $("admin-statement-school").value;
    const bankName = $("admin-statement-bank").value.trim();
    if (!school || !bankName) {
      setStatus("Choose a school and enter the bank or institution name.", "error");
      return;
    }
    const button = $("admin-statement-save");
    button.disabled = true;
    button.textContent = "Importing...";
    setStatus("Deduplicating statement rows and saving new transactions...");
    try {
      const result = await window.PACNativeForms.request("uploadBankStatement", {
        token: currentSession.token,
        school: school,
        bankName: bankName,
        fileName: pendingUpload.fileName,
        statementId: pendingUpload.statementId,
        statementCsv: pendingUpload.statementCsv
      });
      if (result.spreadsheetUrl) {
        $("admin-statement-master-link").href = result.spreadsheetUrl;
        $("admin-statement-master-link").hidden = false;
      }
      const errors = (result.errors || []).map((item) => "Row " + item.rowNumber + ": " + item.message).join(" ");
      setStatus(
        `Import ${result.status.toLowerCase()}: ${result.total} total, ${result.imported} imported, ${result.duplicates} duplicates, ${result.failed} failed.${errors ? " " + errors : ""}`,
        result.failed ? "error" : "success"
      );
      pendingUpload = null;
      $("admin-statement-file").value = "";
      $("admin-statement-save").hidden = true;
      await loadHistory();
    } catch (error) {
      setStatus(error.message || "Unable to import the statement.", "error");
    } finally {
      button.textContent = "Import transactions";
      if (!$("admin-statement-save").hidden) button.disabled = !pendingUpload;
    }
  }

  function resetForm() {
    $("admin-statement-form").reset();
    clearPreview();
    if (currentSession && currentSession.user.role !== "superadmin") {
      $("admin-statement-school").value = currentSession.user.school;
    }
    setStatus(currentSession ? "Choose a PDF, Excel, or CSV statement to begin." : "Sign in with a secure school admin account to upload a bank statement.");
  }

  function showSection(session) {
    const section = $("admin-statement-upload-section");
    if (!section) return;
    currentSession = session && session.token && session.user &&
      ["superadmin", "school-admin", "publications-admin"].includes(session.user.role) ? session : null;
    section.hidden = !currentSession;
    section.setAttribute("aria-hidden", String(!currentSession));
    if (currentSession) {
      const schoolSelect = $("admin-statement-school");
      if (currentSession.user.role === "superadmin") {
        schoolSelect.disabled = false;
      } else {
        schoolSelect.value = currentSession.user.school;
        schoolSelect.disabled = true;
      }
      const selectedSchool = schoolSelect.value || currentSession.user.school;
      setStatus("Choose a statement for " + (SCHOOL_NAMES[selectedSchool] || "the selected school") + ".");
      loadHistory();
    } else {
      resetForm();
      renderHistory([]);
      $("statement-upload-errors").replaceChildren();
    }
  }

  function init() {
    const form = $("admin-statement-form");
    if (!form) return;
    showSection(null);
    $("admin-statement-file").addEventListener("change", (event) => readStatement(event.target.files[0]));
    $("admin-statement-clear").addEventListener("click", resetForm);
    $("admin-statement-school").addEventListener("change", () => {
      clearPreview();
      $("statement-upload-errors").replaceChildren();
      loadHistory();
    });
    form.addEventListener("submit", saveStatement);
    document.addEventListener("prayas:secure-admin-session", (event) => showSection(event.detail));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
