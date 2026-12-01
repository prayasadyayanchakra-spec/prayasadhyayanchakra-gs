(function () {
  const DRAFT_KEY = "prayasStudentFeePaymentDraftV1";
  const lookupForm = document.getElementById("student-lookup-form");
  const status = document.getElementById("student-fee-status");
  const dashboard = document.getElementById("student-fee-dashboard");
  const paymentDialog = document.getElementById("fee-payment-dialog");
  const paymentForm = document.getElementById("fee-payment-form");
  let currentStudent = null;
  let activeDue = null;
  let activePayment = null;
  let busy = false;

  function setStatus(message, state) {
    status.textContent = message;
    status.className = "fees-status" + (state ? " is-" + state : "");
  }

  function setDialogStatus(message, state) {
    const element = document.getElementById("fee-payment-dialog-status");
    element.textContent = message || "";
    element.className = "fees-status" + (state ? " is-" + state : "");
  }

  function money(amount) {
    return "₹" + Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function newId() {
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error("Secure random IDs are unavailable in this browser.");
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function saveDraft() {
    if (!activePayment) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(activePayment));
    } catch (error) {
      throw new Error("This browser could not preserve the payment draft. Enable session storage and try again.");
    }
  }

  function readDraft() {
    try {
      return JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    } catch (error) {
      sessionStorage.removeItem(DRAFT_KEY);
      return null;
    }
  }

  function clearDraft() {
    sessionStorage.removeItem(DRAFT_KEY);
    activePayment = null;
    activeDue = null;
  }

  async function request(action, payload) {
    if (!window.PACNativeForms) throw new Error("The secure payment service is not available.");
    return window.PACNativeForms.request(action, payload);
  }

  function showSchoolChoices(schools) {
    const select = document.getElementById("student-school");
    select.replaceChildren(new Option("Choose your school", ""));
    schools.forEach((school) => select.add(new Option(school.schoolName, school.schoolKey)));
  }

  function createDueCard(due) {
    const article = document.createElement("article");
    article.className = "due-card";
    const top = document.createElement("div");
    top.className = "due-card-top";
    const details = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = due.feeType === "yearly" ? due.period : new Date(due.period + "-01T00:00:00").toLocaleDateString("en", { month: "long", year: "numeric" });
    const amount = document.createElement("div");
    amount.className = "due-card-amount";
    amount.textContent = money(due.amount);
    details.append(heading, amount);
    const badge = document.createElement("span");
    badge.className = "due-status";
    badge.textContent = due.status;
    if (due.status === "DUE") badge.classList.add("is-due");
    if (due.status === "PAID") badge.classList.add("is-paid");
    if (due.status.indexOf("PENDING") >= 0) badge.classList.add("is-pending");
    top.append(details, badge);
    article.appendChild(top);

    if (due.matchingStatus && due.status.indexOf("PENDING") >= 0) {
      const match = document.createElement("small");
      match.textContent = "Transaction match: " + due.matchingStatus;
      article.appendChild(match);
    }
    if (due.status === "DUE" || due.status === "UPCOMING") {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Pay Now · " + money(due.amount);
      button.disabled = Number(due.amount) <= 0;
      button.addEventListener("click", () => openPayment(due));
      article.appendChild(button);
    } else {
      const note = document.createElement("small");
      note.textContent = due.status === "PAID" ? "Verified payment recorded." : "A payment request is being reviewed.";
      article.appendChild(note);
    }
    return article;
  }

  function renderHistory(records) {
    const body = document.getElementById("payment-history");
    body.replaceChildren();
    if (!records.length) {
      const row = body.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 6;
      cell.textContent = "No verified payments yet.";
      return;
    }
    records.forEach((payment) => {
      const row = body.insertRow();
      [payment.period, payment.feeType, money(payment.amount), payment.method, payment.paidDate, payment.receiptId]
        .forEach((value) => { row.insertCell().textContent = value || "—"; });
    });
  }

  function renderDashboard(data) {
    currentStudent = data.student;
    document.getElementById("student-name").textContent = data.student.fullName;
    document.getElementById("student-detail").textContent =
      `${data.student.schoolName} · Class ${data.student.className} · Roll ${data.student.rollNumber} · Student ID ${data.student.studentId}`;
    document.getElementById("student-outstanding").textContent = money(data.outstandingAmount);
    const monthly = document.getElementById("monthly-dues");
    monthly.replaceChildren();
    (data.monthlyDues || []).forEach((due) => monthly.appendChild(createDueCard(due)));
    const yearly = document.getElementById("yearly-dues");
    yearly.replaceChildren();
    (data.yearlyDues || []).forEach((due) => yearly.appendChild(createDueCard(due)));
    document.getElementById("yearly-dues-section").hidden = !(data.yearlyDues || []).length;
    renderHistory(data.paymentHistory || []);
    dashboard.hidden = false;
  }

  async function loadDashboard(options) {
    const formData = new FormData(lookupForm);
    const rollNumber = String(formData.get("rollNumber") || "").trim();
    const school = String(formData.get("school") || "");
    if (!rollNumber) return;
    const button = document.getElementById("student-lookup-button");
    button.disabled = true;
    dashboard.hidden = true;
    setStatus("Looking up verified student and fee records...");
    try {
      const result = await request("studentFeeDashboard", { rollNumber: rollNumber, school: school });
      if (result.ambiguousSchools) {
        showSchoolChoices(result.ambiguousSchools);
        setStatus("More than one student has this roll number. Select your school and search again.", "error");
        return;
      }
      if (!result.found) {
        setStatus(result.message || "Student not found or not yet verified.", "error");
        return;
      }
      renderDashboard(result);
      setStatus("Fee details loaded. Only verified payments count as paid.", "success");
      if (options && options.restoreDraft) restoreDraftForStudent(options.restoreDraft);
    } catch (error) {
      setStatus(error.message || "Unable to load the student fee dashboard.", "error");
    } finally {
      button.disabled = false;
    }
  }

  function openPayment(due) {
    if (!currentStudent) return;
    activeDue = due;
    activePayment = {
      rollNumber: currentStudent.rollNumber,
      school: currentStudent.schoolKey,
      feeType: due.feeType,
      period: due.period,
      amount: Number(due.amount),
      paymentMethod: "",
      paymentReference: "",
      utr: "",
      submissionId: newId()
    };
    document.getElementById("payment-dialog-title").textContent =
      (due.feeType === "yearly" ? "Yearly" : "Monthly") + " fee · " + due.period;
    document.getElementById("payment-amount").textContent = money(due.amount);
    paymentForm.reset();
    document.getElementById("utr-field").hidden = true;
    document.getElementById("upi-payment-note").hidden = true;
    document.getElementById("fee-payment-submit").disabled = true;
    document.getElementById("fee-payment-submit").textContent = "Choose a payment method";
    setDialogStatus("");
    paymentDialog.showModal();
  }

  function buildPaymentUrl(intent) {
    const params = new URLSearchParams({
      pa: intent.upiId,
      pn: intent.schoolName,
      tr: intent.paymentReference,
      tn: `School fee ${intent.feeType} ${intent.period}`,
      am: Number(intent.amount).toFixed(2),
      cu: "INR"
    });
    const appScheme = {
      "Google Pay": "tez",
      PhonePe: "phonepe",
      Paytm: "paytmmp"
    }[intent.paymentMethod];
    return `${appScheme}://upi/pay?${params.toString()}`;
  }

  function updateMethod(method) {
    if (!activePayment) return;
    activePayment.paymentMethod = method;
    paymentForm.querySelectorAll(".payment-methods label").forEach((label) => {
      label.classList.toggle("is-selected", label.querySelector("input").value === method);
    });
    const utrField = document.getElementById("utr-field");
    const note = document.getElementById("upi-payment-note");
    const button = document.getElementById("fee-payment-submit");
    const isUpi = ["Google Pay", "PhonePe", "Paytm"].includes(method);
    note.hidden = !isUpi || !activePayment.paymentReference;
    utrField.hidden = !isUpi || !activePayment.paymentReference;
    document.getElementById("fee-payment-utr").required = isUpi && Boolean(activePayment.paymentReference);
    button.disabled = !method || busy;
    button.textContent = !method
      ? "Choose a payment method"
      : method === "Cash"
        ? "Submit cash payment request"
        : activePayment.paymentReference
          ? "Submit UTR for verification"
          : "Open " + method;
    try {
      saveDraft();
    } catch (error) {
      setDialogStatus(error.message, "error");
      button.disabled = true;
    }
  }

  async function createIntentAndOpenApp() {
    const result = await request("createStudentFeePaymentIntent", {
      rollNumber: activePayment.rollNumber,
      school: activePayment.school,
      feeType: activePayment.feeType,
      period: activePayment.period,
      paymentMethod: activePayment.paymentMethod
    });
    activePayment.paymentReference = result.paymentReference;
    activePayment.amount = Number(result.amount);
    document.getElementById("payment-amount").textContent = money(result.amount);
    document.getElementById("upi-payment-note").hidden = false;
    document.getElementById("utr-field").hidden = false;
    document.getElementById("fee-payment-utr").required = true;
    document.getElementById("fee-payment-submit").textContent = "Submit UTR for verification";
    setDialogStatus("The app request is ready. Payment is not confirmed until the bank transaction is matched and approved.", "success");
    saveDraft();
    window.location.href = buildPaymentUrl(result);
  }

  async function submitPayment(event) {
    event.preventDefault();
    if (!activePayment || busy) return;
    const method = paymentForm.elements.paymentMethod.value;
    if (!method) {
      setDialogStatus("Choose a payment method.", "error");
      return;
    }
    activePayment.paymentMethod = method;
    if (method !== "Cash" && !activePayment.paymentReference) {
      busy = true;
      document.getElementById("fee-payment-submit").disabled = true;
      try {
        await createIntentAndOpenApp();
      } catch (error) {
        setDialogStatus(error.message || "Unable to create the payment request.", "error");
      } finally {
        busy = false;
        document.getElementById("fee-payment-submit").disabled = false;
      }
      return;
    }
    if (method !== "Cash") {
      activePayment.utr = document.getElementById("fee-payment-utr").value.trim();
      if (!/^[A-Za-z0-9-]{8,30}$/.test(activePayment.utr)) {
        setDialogStatus("Enter a valid UTR of 8–30 letters or digits.", "error");
        return;
      }
    }
    busy = true;
    const button = document.getElementById("fee-payment-submit");
    button.disabled = true;
    button.textContent = "Submitting...";
    try {
      const result = await request("submitStudentFeePayment", {
        ...activePayment,
        paymentMethod: method
      });
      clearDraft();
      paymentDialog.close();
      setStatus(method === "Cash"
        ? `Cash payment request ${result.paymentId} submitted. Status: CASH – PENDING COLLECTION.`
        : `Payment request ${result.paymentId} submitted. Status: PENDING VERIFICATION; transaction match: ${result.matchingStatus}.`, "success");
      await loadDashboard();
    } catch (error) {
      setDialogStatus(error.message || "Unable to submit the payment request.", "error");
      button.disabled = false;
      button.textContent = method === "Cash" ? "Submit cash payment request" : "Submit UTR for verification";
    } finally {
      busy = false;
    }
  }

  function restoreDraftForStudent(draft) {
    if (!draft || draft.rollNumber !== currentStudent.rollNumber || draft.school !== currentStudent.schoolKey) return;
    activePayment = draft;
    activeDue = { feeType: draft.feeType, period: draft.period, amount: draft.amount };
    document.getElementById("payment-dialog-title").textContent =
      (draft.feeType === "yearly" ? "Yearly" : "Monthly") + " fee · " + draft.period;
    document.getElementById("payment-amount").textContent = money(draft.amount);
    paymentDialog.showModal();
    const selected = Array.from(paymentForm.elements.paymentMethod).find((radio) => radio.value === draft.paymentMethod);
    if (selected) selected.checked = true;
    if (draft.paymentReference) {
      document.getElementById("upi-payment-note").hidden = false;
      document.getElementById("utr-field").hidden = false;
      document.getElementById("fee-payment-utr").required = true;
      document.getElementById("fee-payment-utr").value = draft.utr || "";
    }
    updateMethod(draft.paymentMethod);
    setDialogStatus(draft.paymentReference
      ? "Return from your UPI app and submit the transaction reference. A return does not confirm payment."
      : "Your payment details have been restored.", "success");
  }

  lookupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadDashboard();
  });
  paymentForm.addEventListener("submit", submitPayment);
  paymentForm.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => {
    radio.addEventListener("change", () => updateMethod(radio.value));
  });
  document.getElementById("fee-payment-utr").addEventListener("input", (event) => {
    if (!activePayment) return;
    activePayment.utr = event.target.value;
    try {
      saveDraft();
    } catch (error) {
      setDialogStatus(error.message, "error");
    }
  });
  document.getElementById("payment-dialog-close").addEventListener("click", () => paymentDialog.close());
  document.getElementById("payment-dialog-cancel").addEventListener("click", () => paymentDialog.close());
  paymentDialog.addEventListener("click", (event) => {
    if (event.target === paymentDialog) paymentDialog.close();
  });

  const savedDraft = readDraft();
  if (savedDraft) {
    document.getElementById("student-roll").value = savedDraft.rollNumber || "";
    document.getElementById("student-school").value = savedDraft.school || "";
    loadDashboard({ restoreDraft: savedDraft });
  }
})();
