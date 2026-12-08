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
  let classRequestNumber = 0;
  let monthlyDues = [];
  let yearlyDues = [];
  let visibleUpcomingMonths = 4;
  let qrAvailable = false;

  function decoratePaymentMethodLogos() {
    const logos = { "Google Pay": "gpaylogo.webp", PhonePe: "phonepelogo.png", Paytm: "paytmlogo.jpg" };
    paymentForm.querySelectorAll(".payment-methods label").forEach((label) => {
      const radio = label.querySelector('input[name="paymentMethod"]');
      const icon = label.querySelector(".method-icon");
      if (!radio || !icon) return;
      label.setAttribute("aria-label", radio.value);
      if (logos[radio.value]) icon.innerHTML = `<img src="../../assets/images/SCHOOLS/${logos[radio.value]}" alt="">`;
    });
  }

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
    loadAvailableClasses("");
  }

  function createDueCard(due) {
    const article = document.createElement("article");
    article.className = "due-card";
    const top = document.createElement("div");
    top.className = "due-card-top";
    const details = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = due.feeType === "yearly" ? "Yearly fee · " + due.period : new Date(due.period + "-01T00:00:00").toLocaleDateString("en", { month: "long", year: "numeric" });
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

    if (due.feeType === "monthly" && Number.isFinite(due.baseFee) && Number.isFinite(due.lateFine)) {
      const breakdown = document.createElement("small");
      breakdown.textContent = "Monthly fee " + money(due.baseFee) + " + late fine " + money(due.lateFine) +
        " (" + due.lateDays + " days)";
      article.appendChild(breakdown);
    }
    if (due.matchingStatus && due.matchingStatus !== "NOT APPLICABLE" &&
        due.status.indexOf("PENDING") >= 0 && due.status.indexOf("CASH") !== 0) {
      const match = document.createElement("small");
      match.textContent = "Transaction match: " + due.matchingStatus;
      article.appendChild(match);
    }
    if (due.feeType === "yearly" && due.status === "UPCOMING") {
      const note = document.createElement("small");
      const startYear = Number(due.period.split("-")[0]);
      note.textContent = "Based on the current class fee; payable from " + (startYear >= 2027 ? "March " : "December ") + startYear + ".";
      article.appendChild(note);
    } else if (due.status === "DUE" || due.status === "UPCOMING") {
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

  function renderMonthlyDues() {
    const monthly = document.getElementById("monthly-dues");
    const yearly = document.getElementById("yearly-dues");
    const pairedYears = new Set();
    let upcomingCount = 0;
    monthly.replaceChildren();
    monthlyDues.forEach((due) => {
      if (due.status === "UPCOMING") {
        upcomingCount += 1;
        if (upcomingCount > visibleUpcomingMonths) return;
      }
      const month = /^(\d{4})-03$/.exec(due.period);
      const startYear = month && Number(month[1]);
      const annual = startYear >= 2027 && yearlyDues.find((item) => item.period === startYear + "-" + (startYear + 1));
      if (annual) {
        const pair = document.createElement("div");
        pair.className = "march-fee-pair";
        pair.setAttribute("role", "group");
        pair.setAttribute("aria-label", "March " + startYear + " monthly and yearly fees");
        pair.append(createDueCard(due), createDueCard(annual));
        monthly.appendChild(pair);
        pairedYears.add(annual.period);
      } else {
        monthly.appendChild(createDueCard(due));
      }
    });
    document.getElementById("monthly-dues-more").hidden = upcomingCount <= visibleUpcomingMonths;
    yearly.replaceChildren();
    const remainingYearly = yearlyDues.filter((due) => !pairedYears.has(due.period));
    remainingYearly.forEach((due) => yearly.appendChild(createDueCard(due)));
    document.getElementById("yearly-dues-section").hidden = !remainingYearly.length;
  }

  function renderDashboard(data) {
    currentStudent = data.student;
    document.getElementById("student-name").textContent = data.student.fullName;
    document.getElementById("student-detail").textContent =
      `${data.student.schoolName} · Class ${data.student.className} · Roll ${data.student.rollNumber} · Student ID ${data.student.studentId}`;
    document.getElementById("student-outstanding").textContent = money(data.outstandingAmount);
    monthlyDues = data.monthlyDues || [];
    yearlyDues = data.yearlyDues || [];
    visibleUpcomingMonths = 4;
    renderMonthlyDues();
    renderHistory(data.paymentHistory || []);
    dashboard.hidden = false;
  }

  async function loadDashboard(options) {
    const formData = new FormData(lookupForm);
    const rollNumber = String(formData.get("rollNumber") || "").trim();
    const school = String(formData.get("school") || "");
    const className = String(formData.get("class") || "").trim();
    if (!rollNumber) return;
    if (school && document.getElementById("student-class").disabled) {
      setStatus("Wait for the school's classes to load before looking up a student.", "error");
      return;
    }
    const button = document.getElementById("student-lookup-button");
    button.disabled = true;
    dashboard.hidden = true;
    setStatus("Looking up verified student from VERIFIED_STUDENTS sheet...");
    try {
      const result = await request("studentFeeDashboard", {
        rollNumber: rollNumber,
        school: school,
        className: className
      });
      if (result.ambiguousSchools) {
        showSchoolChoices(result.ambiguousSchools);
        setStatus("More than one verified student has this roll number. Select your school and search again.", "error");
        return;
      }
      if (result.ambiguousClasses) {
        setStatus("More than one student has this roll number. Select the school and class and search again.", "error");
        return;
      }
      if (!result.found) {
        setStatus(result.message || "Student not found in verified records. Contact your school if recently admitted with CASH.", "error");
        return;
      }
      if ((school && result.student.schoolKey !== school) ||
          (className && String(result.student.className || "").trim().toLowerCase().replace(/\s+/g, " ") !== className.toLowerCase().replace(/\s+/g, " "))) {
        throw new Error("The returned student does not match the selected school and class. Contact your school.");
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

  function updateQrControls() {
    const method = activePayment ? activePayment.paymentMethod : "";
    const isUpi = ["Google Pay", "PhonePe", "Paytm"].includes(method);
    const claimed = Boolean(activePayment && activePayment.qrPaymentClaimed);
    const hasReference = Boolean(activePayment && activePayment.paymentReference);
    document.getElementById("school-qr-payment").hidden = method === "Cash" || Boolean(activePayment && activePayment.alreadyPaid) || (hasReference && !claimed);
    document.getElementById("school-qr-image").hidden = !qrAvailable || claimed || hasReference;
    if (claimed) document.getElementById("school-qr-error").hidden = true;
    document.getElementById("school-qr-instructions").textContent = claimed
      ? "You indicated that you paid by QR. Do not pay again; continue below to submit the UTR."
      : "Select the UPI app you will use, scan the QR and pay the exact amount above. Then select I paid using QR.";
    const button = document.getElementById("school-qr-paid");
    button.hidden = hasReference;
    button.disabled = !isUpi || (!qrAvailable && !claimed) || busy;
    button.textContent = activePayment && activePayment.qrPaymentClaimed ? "Continue QR payment" : "I paid using QR";
    document.getElementById("school-qr-instructions").hidden = true;
    button.hidden = true;
    button.disabled = true;
  }

  function configureSchoolQr(student) {
    const image = document.getElementById("school-qr-image");
    const error = document.getElementById("school-qr-error");
    const filename = window.PACSchoolPaymentQr[student.schoolKey];
    qrAvailable = false;
    image.hidden = true;
    image.removeAttribute("src");
    error.hidden = Boolean(filename);
    if (filename) {
      image.alt = student.schoolName + " UPI payment QR code";
      image.src = "../../assets/images/SCHOOLS/" + filename;
    } else {
      error.textContent = "The school QR code is unavailable. Use a payment app or contact the school.";
    }
    updateQrControls();
  }

  function openPayment(due) {
    if (!currentStudent) return;
    if (readDraft()) {
      setStatus("A saved payment request already exists. Reload to restore it or contact your school before starting another.", "error");
      return;
    }
    activeDue = due;
    activePayment = {
      studentId: currentStudent.studentId,
      rollNumber: currentStudent.rollNumber,
      school: currentStudent.schoolKey,
      className: currentStudent.className,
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
    const fineNote = document.getElementById("payment-fine-note");
    fineNote.hidden = due.feeType !== "monthly";
    fineNote.textContent = due.feeType === "monthly"
      ? "Late fine: ₹5 per day from the following month. For UPI, the bank transaction date determines the amount; the statement must be imported before submitting the UTR."
      : "";
    document.getElementById("refresh-fee-intent").hidden = true;
    paymentForm.reset();
    configureSchoolQr(currentStudent);
    document.getElementById("utr-field").hidden = false;
    document.getElementById("fee-payment-utr").disabled = false;
    document.getElementById("fee-payment-utr").required = false;
    document.getElementById("existing-utr-actions").hidden = false;
    document.getElementById("submit-existing-utr").disabled = false;
    document.getElementById("upi-payment-note").hidden = true;
    document.getElementById("fee-payment-submit").disabled = true;
    document.getElementById("fee-payment-submit").hidden = false;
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
    if ((activePayment.paymentReference || activePayment.qrPaymentClaimed || activePayment.alreadyPaid) && activePayment.paymentMethod !== method) {
      paymentForm.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => {
        radio.checked = radio.value === activePayment.paymentMethod;
      });
      setDialogStatus("Complete the existing payment request before changing payment method.", "error");
      return;
    }
    activePayment.paymentMethod = method;
    paymentForm.querySelectorAll(".payment-methods label").forEach((label) => {
      label.classList.toggle("is-selected", label.querySelector("input").value === method);
    });
    const utrField = document.getElementById("utr-field");
    const note = document.getElementById("upi-payment-note");
    const button = document.getElementById("fee-payment-submit");
    const isUpi = ["Google Pay", "PhonePe", "Paytm", "UPI"].includes(method);
    note.hidden = !isUpi || !activePayment.paymentReference;
    note.hidden = true;
    utrField.hidden = method === "Cash";
    document.getElementById("fee-payment-utr").disabled = method === "Cash";
    document.getElementById("fee-payment-utr").required = isUpi && Boolean(activePayment.paymentReference);
    document.getElementById("existing-utr-actions").hidden = method === "Cash" || (Boolean(activePayment.paymentReference) && method !== "UPI");
    document.getElementById("submit-existing-utr").disabled = busy;
    document.getElementById("refresh-fee-intent").hidden = !activePayment.paymentReference || method === "Cash";
    document.getElementById("refresh-fee-intent").disabled = busy;
    button.hidden = method === "UPI";
    button.hidden = isUpi && !activePayment.paymentReference;
    button.disabled = !method || busy || ((activePayment.qrPaymentClaimed || activePayment.alreadyPaid) && !activePayment.paymentReference);
    button.textContent = !method
      ? "Choose a payment method"
      : method === "Cash"
        ? "Submit cash payment request"
        : activePayment.paymentReference
          ? "Submit UTR for verification"
          : "Redirecting to " + method + "…";
    updateQrControls();
    try {
      saveDraft();
    } catch (error) {
      setDialogStatus(error.message, "error");
      button.disabled = true;
      document.getElementById("school-qr-paid").disabled = true;
      document.getElementById("submit-existing-utr").disabled = true;
    }
  }

  async function createPaymentIntent(openApp) {
    const result = await request("createStudentFeePaymentIntent", {
      studentId: activePayment.studentId,
      rollNumber: activePayment.rollNumber,
      school: activePayment.school,
      className: activePayment.className,
      feeType: activePayment.feeType,
      period: activePayment.period,
      paymentMethod: activePayment.paymentMethod
    });
    if (!openApp && activePayment.feeType !== "monthly" && Number(result.amount) !== Number(activePayment.amount)) {
      throw new Error("The fee amount has changed. Contact the school before submitting this payment.");
    }
    activePayment.paymentReference = result.paymentReference;
    if (openApp) {
      activePayment.amount = Number(result.amount);
      document.getElementById("payment-amount").textContent = money(result.amount);
    }
    document.getElementById("upi-payment-note").hidden = false;
    document.getElementById("utr-field").hidden = false;
    document.getElementById("fee-payment-utr").required = true;
    document.getElementById("fee-payment-submit").textContent = "Submit UTR for verification";
    setDialogStatus("Enter the UTR. Payment remains pending until matched and approved; monthly UPI fees use the bank payment date.", "success");
    saveDraft();
    updateQrControls();
    if (openApp) window.location.href = buildPaymentUrl(result);
  }

  async function redirectToUpiApp(method) {
    if (!activePayment || busy || activePayment.paymentReference || !["Google Pay", "PhonePe", "Paytm"].includes(method)) return;
    busy = true;
    paymentForm.querySelector(".payment-methods").disabled = true;
    updateMethod(method);
    try {
      await createPaymentIntent(true);
    } catch (error) {
      setDialogStatus(error.message || "Unable to redirect to the selected UPI app.", "error");
      busy = false;
      paymentForm.querySelector(".payment-methods").disabled = false;
      updateMethod(method);
    }
  }

  async function continueQrPayment() {
    if (!activePayment || busy || !["Google Pay", "PhonePe", "Paytm"].includes(activePayment.paymentMethod)) return;
    activePayment.qrPaymentClaimed = true;
    busy = true;
    paymentForm.querySelector(".payment-methods").disabled = true;
    document.getElementById("fee-payment-submit").disabled = true;
    updateQrControls();
    try {
      saveDraft();
      await createPaymentIntent(false);
    } catch (error) {
      setDialogStatus((error.message || "Unable to prepare QR payment verification.") + " Do not pay again; contact the school if the issue persists.", "error");
    } finally {
      busy = false;
      paymentForm.querySelector(".payment-methods").disabled = false;
      updateMethod(activePayment.paymentMethod);
    }
  }

  async function refreshFeeIntent() {
    if (!activePayment || busy || !activePayment.paymentReference) return;
    busy = true;
    paymentForm.querySelector(".payment-methods").disabled = true;
    updateMethod(activePayment.paymentMethod);
    try {
      await createPaymentIntent(false);
    } catch (error) {
      setDialogStatus((error.message || "Unable to refresh the payment request.") + " Do not pay again; contact the school if the issue persists.", "error");
    } finally {
      busy = false;
      paymentForm.querySelector(".payment-methods").disabled = false;
      updateMethod(activePayment.paymentMethod);
    }
  }

  async function submitPayment(event, existingUtr) {
    event.preventDefault();
    if (!activePayment || busy) return;
    const method = existingUtr ? (activePayment.paymentMethod || "UPI") : paymentForm.elements.paymentMethod.value;
    if (existingUtr) {
      const utr = document.getElementById("fee-payment-utr").value.trim();
      if (method === "Cash" || !/^[A-Za-z0-9-]{8,30}$/.test(utr)) {
        setDialogStatus("Enter a valid UTR of 8–30 letters, digits, or hyphens.", "error");
        return;
      }
      activePayment.utr = utr;
      if (!activePayment.paymentReference) {
        activePayment.paymentMethod = method;
        activePayment.alreadyPaid = true;
        busy = true;
        paymentForm.querySelector(".payment-methods").disabled = true;
        document.getElementById("fee-payment-submit").disabled = true;
        document.getElementById("submit-existing-utr").disabled = true;
        updateQrControls();
        let prepared = false;
        try {
          saveDraft();
          await createPaymentIntent(false);
          prepared = true;
        } catch (error) {
          setDialogStatus((error.message || "Unable to prepare payment verification.") + " Do not pay again; contact the school if the issue persists.", "error");
        } finally {
          busy = false;
          paymentForm.querySelector(".payment-methods").disabled = false;
          updateMethod(method);
        }
        if (!prepared) return;
      }
    }
    if (!method) {
      setDialogStatus("Choose a payment method.", "error");
      return;
    }
    activePayment.paymentMethod = method;
    if (method !== "Cash" && activePayment.qrPaymentClaimed && !activePayment.paymentReference) {
      setDialogStatus("Continue QR payment verification. Do not pay again.", "error");
      return;
    }
    if (method !== "Cash" && !activePayment.paymentReference) {
      busy = true;
      paymentForm.querySelector(".payment-methods").disabled = true;
      document.getElementById("fee-payment-submit").disabled = true;
      updateQrControls();
      try {
        await createPaymentIntent(true);
      } catch (error) {
        setDialogStatus(error.message || "Unable to create the payment request.", "error");
      } finally {
        busy = false;
        paymentForm.querySelector(".payment-methods").disabled = false;
        updateMethod(method);
      }
      return;
    }
    if (method !== "Cash") {
      activePayment.utr = document.getElementById("fee-payment-utr").value.trim();
      if (!/^[A-Za-z0-9-]{8,30}$/.test(activePayment.utr)) {
        setDialogStatus("Enter a valid UTR of 8–30 letters, digits, or hyphens.", "error");
        return;
      }
    }
    busy = true;
    paymentForm.querySelector(".payment-methods").disabled = true;
    document.getElementById("submit-existing-utr").disabled = true;
    updateQrControls();
    const button = document.getElementById("fee-payment-submit");
    button.disabled = true;
    button.textContent = "Submitting...";
    try {
      saveDraft();
      const result = await request("submitStudentFeePayment", {
        ...activePayment,
        paymentMethod: method
      });
      clearDraft();
      
      // Show success message based on payment status
      if (result.status === 'VERIFIED') {
        setDialogStatus("✓ Payment verified automatically!", "success");
        button.textContent = "✓ Payment verified";
        setTimeout(() => {
          paymentDialog.close();
          loadDashboard();
        }, 1500);
      } else if (method === 'Cash') {
        setDialogStatus("Payment submitted. Waiting for admin approval.", "success");
        button.textContent = "✓ Submitted (awaiting approval)";
        setTimeout(() => {
          paymentDialog.close();
          loadDashboard();
        }, 1500);
      } else {
        setDialogStatus("Payment submitted for verification. Transaction match: " + (result.matchingStatus || "pending"), "success");
        button.textContent = "✓ Submitted";
        setTimeout(() => {
          paymentDialog.close();
          loadDashboard();
        }, 1500);
      }
    } catch (error) {
      setDialogStatus(error.message || "Unable to submit the payment request.", "error");
      button.disabled = false;
      button.textContent = method === "Cash" ? "Submit cash payment request" : "Submit UTR for verification";
    } finally {
      busy = false;
      paymentForm.querySelector(".payment-methods").disabled = false;
      document.getElementById("submit-existing-utr").disabled = false;
    }
  }

  function restoreDraftForStudent(draft) {
    if (!draft || !draft.studentId || draft.studentId !== currentStudent.studentId ||
        draft.rollNumber !== currentStudent.rollNumber || draft.school !== currentStudent.schoolKey) {
      setStatus("The saved payment draft could not be matched to this student. Contact your school before paying again.", "error");
      return;
    }
    draft.className = currentStudent.className;
    activePayment = draft;
    activeDue = { feeType: draft.feeType, period: draft.period, amount: draft.amount };
    configureSchoolQr(currentStudent);
    document.getElementById("payment-dialog-title").textContent =
      (draft.feeType === "yearly" ? "Yearly" : "Monthly") + " fee · " + draft.period;
    document.getElementById("payment-amount").textContent = money(draft.amount);
    const fineNote = document.getElementById("payment-fine-note");
    fineNote.hidden = draft.feeType !== "monthly";
    fineNote.textContent = draft.feeType === "monthly"
      ? "Late fine: ₹5 per day from the following month. For UPI, the bank transaction date determines the amount; the statement must be imported before submitting the UTR."
      : "";
    paymentDialog.showModal();
    const selected = Array.from(paymentForm.elements.paymentMethod).find((radio) => radio.value === draft.paymentMethod);
    if (selected) selected.checked = true;
    document.getElementById("fee-payment-utr").value = draft.utr || "";
    if (draft.paymentReference) {
      document.getElementById("upi-payment-note").hidden = false;
      document.getElementById("utr-field").hidden = false;
      document.getElementById("fee-payment-utr").required = true;
    }
    updateMethod(draft.paymentMethod);
    setDialogStatus(draft.alreadyPaid || draft.qrPaymentClaimed
      ? "You reported an existing payment. Do not pay again; submit the UTR for verification."
      : draft.paymentReference
        ? "Return from your UPI app and submit the transaction reference. A return does not confirm payment."
        : "Your payment details have been restored.", "success");
  }

  async function loadAvailableClasses(school, selectedClass) {
    const classSelect = document.getElementById("student-class");
    const classStatus = document.getElementById("student-class-status");
    const requestNumber = ++classRequestNumber;
    classSelect.disabled = true;
    classSelect.replaceChildren(new Option(school ? "Loading classes..." : "Any class", ""));
    classStatus.hidden = true;
    if (!school) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const classes = await window.PACSchoolFeeStructure.load(school, controller.signal);
      if (requestNumber !== classRequestNumber) return;
      classSelect.replaceChildren(new Option("Any class", ""));
      classes.forEach((rows, name) => classSelect.add(new Option(name, name)));
      if (selectedClass && classes.has(selectedClass)) classSelect.value = selectedClass;
      classSelect.disabled = false;
    } catch (error) {
      if (requestNumber !== classRequestNumber) return;
      classSelect.replaceChildren(new Option("Error loading classes", ""));
      classStatus.textContent = "Unable to load the school's fee structure. Select the school again to retry.";
      classStatus.className = "fees-status is-error";
      classStatus.hidden = false;
      document.getElementById("student-school").value = "";
      console.error("School fee structure:", error);
    } finally {
      clearTimeout(timeout);
    }
  }

  lookupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    loadDashboard();
  });
  document.getElementById("monthly-dues-more").addEventListener("click", () => {
    visibleUpcomingMonths += 4;
    renderMonthlyDues();
  });
  document.getElementById("student-school").addEventListener("change", (event) => {
    loadAvailableClasses(event.target.value);
  });
  paymentForm.addEventListener("submit", submitPayment);
  document.getElementById("refresh-fee-intent").addEventListener("click", refreshFeeIntent);
  document.getElementById("submit-existing-utr").addEventListener("click", (event) => submitPayment(event, true));
  document.getElementById("school-qr-paid").addEventListener("click", continueQrPayment);
  document.getElementById("school-qr-image").addEventListener("load", (event) => {
    qrAvailable = true;
    event.target.hidden = false;
    updateQrControls();
  });
  document.getElementById("school-qr-image").addEventListener("error", (event) => {
    qrAvailable = false;
    event.target.hidden = true;
    const error = document.getElementById("school-qr-error");
    error.textContent = "The school QR code could not be loaded. Use a payment app or contact the school.";
    error.hidden = false;
    updateQrControls();
  });
  paymentForm.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      updateMethod(radio.value);
      if (radio.checked && ["Google Pay", "PhonePe", "Paytm"].includes(radio.value)) redirectToUpiApp(radio.value);
    });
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

  decoratePaymentMethodLogos();
  const savedDraft = readDraft();
  if (savedDraft) {
    document.getElementById("student-roll").value = savedDraft.rollNumber || "";
    document.getElementById("student-school").value = savedDraft.school || "";
    if (savedDraft.school) {
      loadAvailableClasses(savedDraft.school, savedDraft.className).then(() => {
        if (document.getElementById("student-school").value !== savedDraft.school ||
            (savedDraft.className && document.getElementById("student-class").value !== savedDraft.className)) {
          setStatus("The saved payment draft could not be restored. Contact your school before paying again.", "error");
          return;
        }
        loadDashboard({ restoreDraft: savedDraft });
      });
    } else {
      loadDashboard({ restoreDraft: savedDraft });
    }
  }
})();
