(function () {
  const ADMIN_SESSION_KEY = "prayasSchoolAdminSessionV1";
  const STATEMENT_SAVE_ENDPOINT = "https://script.google.com/macros/s/AKfycbw8bVQ1ajE4P64jG2xETENMb-Fb9fn91crOxFrMpdX-nRpxcgKPw61jIEMnnkXMCOqc/exec";
  const MAX_FILE_SIZE = 15 * 1024 * 1024;
  const HEADERS = ["Transaction Date", "Value Date", "Description", "Reference / UTR", "Debit", "Credit", "Balance", "Account Holder Name", "IFSC", "Masked Account Number", "UPI ID", "Mode", "Branch"];
  let currentAdmin = null;
  let pendingUpload = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    const element = document.createElement("span");
    element.textContent = String(value || "");
    return element.innerHTML;
  }

  function readAdminSession() {
    try {
      const session = JSON.parse(localStorage.getItem(ADMIN_SESSION_KEY) || "null");
      if (!session || !session.expiresAt || String(session.userId).toUpperCase() !== "SUPERADMIN" || session.role !== "superadmin" || Number(session.expiresAt) < Date.now()) return null;
      return session;
    } catch (error) {
      return null;
    }
  }

  function setStatus(message, state) {
    const status = $("admin-statement-status");
    status.textContent = message;
    status.className = "admin-statement-status" + (state ? " " + state : "");
  }

  function clearPreview() {
    pendingUpload = null;
    $("admin-statement-preview").hidden = true;
    $("admin-statement-results").innerHTML = "";
    $("admin-statement-save").disabled = true;
    $("admin-statement-save").hidden = false;
    $("admin-statement-master-link").hidden = true;
    $("admin-statement-master-link").removeAttribute("href");
  }

  function renderPreview(transactions) {
    $("admin-statement-results").innerHTML = transactions.slice(0, 25).map((transaction) => `
      <tr>
        <td>${escapeHTML(transaction.transactionDate)}</td>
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
    $("admin-statement-count").textContent = transactions.length + (transactions.length === 1 ? " transaction" : " transactions");
    $("admin-statement-preview").hidden = false;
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

  async function readStatement(file) {
    clearPreview();
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      setStatus("Choose a bank statement PDF.", "error");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setStatus("The PDF must be 15 MB or smaller.", "error");
      return;
    }

    const button = $("admin-statement-save");
    button.disabled = true;
    setStatus("Reading statement and extracting transactions...");
    try {
      const transactions = await window.PrayasBankStatementPdf.parsePdf(file);
      pendingUpload = {
        statement: transactionsToCsv(transactions),
        fileName: file.name,
        rowCount: transactions.length
      };
      renderPreview(transactions);
      button.disabled = false;
      setStatus("Found " + transactions.length + " transactions. Review the preview before saving.", "success");
    } catch (error) {
      setStatus(error.message || "Unable to read the bank statement.", "error");
    }
  }

  async function saveStatement(event) {
    event.preventDefault();
    if (!currentAdmin || !pendingUpload) {
      setStatus("Choose a PDF and review its transactions before saving.", "error");
      return;
    }
    const account = $("admin-statement-account").value.trim();
    if (!account) {
      $("admin-statement-account").focus();
      setStatus("Enter the account or institution name.", "error");
      return;
    }

    const button = $("admin-statement-save");
    button.disabled = true;
    button.textContent = "Saving...";
    setStatus("Saving transactions and checking for duplicates...");
    try {
      const healthResponse = await fetch(STATEMENT_SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "healthCheck" })
      });
      if (!healthResponse.ok) {
        const status = healthResponse.status;
        throw new Error(status === 401
          ? "The Apps Script web app returned HTTP 401 Unauthorized. Its deployment access settings do not allow this page to call it."
          : "Unable to check the Google Apps Script deployment (HTTP " + status + ").");
      }
      const health = await healthResponse.json();
      if (!health.ok || health.version !== "statement-payee-details-v3") {
        throw new Error("Update and redeploy the statement Apps Script before uploading. The current deployment does not create the master file or export credits.");
      }
      const response = await fetch(STATEMENT_SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          statement: pendingUpload.statement,
          fileName: pendingUpload.fileName,
          rowCount: pendingUpload.rowCount,
          school: account,
          admin: currentAdmin.userId
        })
      });
      if (!response.ok) throw new Error("The Google Sheet rejected the upload (HTTP " + response.status + ").");
      const result = await response.json();
      if (result.masterSpreadsheetUrl) {
        $("admin-statement-master-link").href = result.masterSpreadsheetUrl;
        $("admin-statement-master-link").hidden = false;
      }
      if (!result.ok) throw new Error(result.error || "The Google Sheet rejected the upload.");
      if (![result.added, result.duplicatesMoved, result.invalidRowsSkipped, result.exportedCredits].every((value) => Number.isFinite(Number(value))) || !result.masterSpreadsheetUrl) {
        throw new Error("The statement Apps Script returned incomplete save results. Check the Google Sheets before retrying.");
      }
      setStatus("Saved " + result.added + " new transactions to the master sheet; moved " + result.duplicatesMoved + " duplicates to its Duplicates tab and exported " + result.exportedCredits + " credit rows.", "success");
      pendingUpload = null;
      $("admin-statement-file").value = "";
      $("admin-statement-save").hidden = true;
    } catch (error) {
      setStatus(error.message || "Unable to save transactions to the Google Sheet.", "error");
    } finally {
      button.textContent = "Save to Google Sheet";
      if (!$("admin-statement-save").hidden) button.disabled = !pendingUpload;
    }
  }

  function resetForm() {
    $("admin-statement-form").reset();
    $("admin-statement-account").value = "Bokakhat Jatiya Bidyalay";
    $("admin-statement-save").hidden = false;
    clearPreview();
    setStatus(currentAdmin ? "Choose a text-based bank statement PDF to begin." : "Login as Super Admin to upload a bank statement.");
  }

  function showSection(admin) {
    const section = $("admin-statement-upload-section");
    if (!section) return;
    currentAdmin = admin && admin.role === "superadmin" ? admin : null;
    section.hidden = !currentAdmin;
    section.setAttribute("aria-hidden", String(!currentAdmin));
    document.querySelectorAll("[data-superadmin-statement-link]").forEach((link) => {
      link.hidden = !currentAdmin;
    });
    if (!currentAdmin) {
      resetForm();
    } else {
      setStatus("Choose a text-based bank statement PDF to begin.");
    }
  }

  function init() {
    const section = $("admin-statement-upload-section");
    const form = $("admin-statement-form");
    if (!section || !form) return;

    showSection(readAdminSession());
    $("admin-statement-file").addEventListener("change", (event) => readStatement(event.target.files[0]));
    $("admin-statement-clear").addEventListener("click", resetForm);
    form.addEventListener("submit", saveStatement);
    document.addEventListener("prayas:admin-login", (event) => showSection(event.detail));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
