(function () {
  const form = document.getElementById('admission-form');
  if (!form) return;

  const schoolSelect = document.getElementById('admission-school');
  const classSelect = document.getElementById('admission-class');
  const notice = document.getElementById('admission-notice');
  const upiPanel = document.getElementById('upi-panel');
  const cashNote = document.getElementById('cash-note');
  const utrField = document.getElementById('utr-field');
  const utrInput = document.getElementById('utr');
  const openUpiButton = document.getElementById('open-upi-button');
  const qrPanel = document.getElementById('admission-qr');
  const qrImage = document.getElementById('admission-qr-image');
  const qrError = document.getElementById('admission-qr-error');
  const qrPaid = document.getElementById('admission-qr-paid');
  const submitButton = document.getElementById('submit-application');
  const resultPanel = document.getElementById('application-result');
  const progressItems = Array.from(document.querySelectorAll('[data-progress]'));
  const params = new URLSearchParams(window.location.search);
  const storageKey = 'pac-admission-draft-v1';
  const feeByClass = new Map();
  let paymentIntent = null;
  let qrClaim = null;
  let qrAvailable = false;
  let paymentBusy = false;
  let pendingSelection = null;
  let classRequestNumber = 0;

  function simplifyPaymentChoices() {
    const iconMarkup = {
      'Google Pay': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#4285f4" stroke-width="3"/><path d="M12 12h9" stroke="#34a853" stroke-width="3"/><path d="M12 3a9 9 0 0 1 7.8 4.5" stroke="#ea4335" stroke-width="3" fill="none"/><path d="M4.2 16.5A9 9 0 0 1 12 3" stroke="#fbbc05" stroke-width="3" fill="none"/></svg>',
      PhonePe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#5f259f"/><path d="M8 7.3h4.1c2.3 0 3.9 1.3 3.9 3.4 0 1.7-1 2.8-2.5 3.3l2.9 2.7h-3.1l-2.6-2.4H11v2.4H8V7.3Zm3 2.4v2.2h1c.7 0 1.1-.4 1.1-1.1 0-.7-.4-1.1-1.1-1.1h-1Z" fill="#fff"/></svg>',
      Paytm: '<svg viewBox="0 0 48 24" aria-hidden="true"><text x="1" y="17" font-family="Arial,sans-serif" font-size="15" font-weight="800" fill="#007bc7">paytm</text></svg>',
      Cash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 9h.01M18 15h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
    };

    form.querySelectorAll('.payment-option').forEach((option) => {
      const radio = option.querySelector('input[name="paymentMethod"]');
      const icon = option.querySelector('.payment-icon');
      if (!radio || !icon) return;
      option.setAttribute('aria-label', radio.value);
      if (radio.value === 'Cash') option.classList.add('cash-option');
      icon.innerHTML = iconMarkup[radio.value] || '';
    });

    document.querySelectorAll('#upi-panel > p, #admission-qr-instructions').forEach((element) => { element.hidden = true; });
    openUpiButton.hidden = true;
    cashNote.innerHTML = '<span id="cash-payment-status">Under review</span><button type="button" class="cash-paid-button" id="cash-paid">Paid</button>';
    document.getElementById('cash-paid').addEventListener('click', () => {
      document.getElementById('cash-payment-status').textContent = 'Under review';
      const button = document.getElementById('cash-paid');
      button.textContent = 'Under review';
      button.disabled = true;
    });
  }

  function showNotice(message, isError) {
    notice.textContent = message;
    notice.className = `notice is-visible ${isError ? 'is-error' : 'is-success'}`;
  }

  function setProgress(step) {
    progressItems.forEach((item) => item.classList.toggle('is-current', item.dataset.progress === step));
  }

  function readDraft() {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) || '{}');
    } catch (error) {
      sessionStorage.removeItem(storageKey);
      return {};
    }
  }

  function saveDraft() {
    const values = Object.fromEntries(new FormData(form).entries());
    delete values.aadhaar;
    const locked = qrClaim || paymentIntent || pendingSelection;
    if (locked) {
      values.school = locked.school || locked.source;
      values.className = locked.className;
      values.paymentMethod = locked.paymentMethod;
    }
    const draft = {
      values,
      submissionId: readDraft().submissionId || createSubmissionId(),
      paymentIntent,
      qrClaim
    };
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
  }

  function createSubmissionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return `PAC-${Date.now()}-${Math.random().toString(36).slice(2, 18)}`;
  }

  function restoreDraft() {
    const draft = readDraft();
    if (!draft.values) return;
    Object.entries(draft.values).forEach(([name, value]) => {
      const field = form.elements.namedItem(name);
      if (!field) return;
      if (field instanceof RadioNodeList) {
        Array.from(field).forEach((radio) => { radio.checked = radio.value === value; });
      } else {
        field.value = value;
      }
    });
    paymentIntent = draft.paymentIntent || null;
    qrClaim = draft.qrClaim || null;
    const locked = qrClaim || paymentIntent;
    if (locked) {
      form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => { radio.checked = radio.value === locked.paymentMethod; });
    }
  }

  function updateSummary() {
    document.getElementById('summary-school').textContent =
      schoolSelect.selectedOptions[0] && schoolSelect.value ? schoolSelect.selectedOptions[0].textContent : 'Not selected';
    document.getElementById('summary-student').textContent = form.elements.fullName.value.trim() || 'Enter student name';
    document.getElementById('summary-class').textContent = classSelect.value || 'Not selected';
    const selected = feeByClass.get(classSelect.value);
    document.getElementById('summary-fee').textContent = selected && selected.admissionFee != null
      ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(selected.admissionFee)
      : '—';
  }

  async function loadClasses(school, preferredClass) {
    const requestNumber = ++classRequestNumber;
    classSelect.disabled = true;
    classSelect.replaceChildren(new Option('Loading classes…', ''));
    feeByClass.clear();
    updateSummary();
    if (!school) {
      classSelect.replaceChildren(new Option('Select a school first', ''));
      return;
    }

    try {
      const result = await window.PACNativeForms.request('admissionOptions', { school });
      if (requestNumber !== classRequestNumber) return;
      classSelect.replaceChildren(new Option('Select class', ''));
      result.classes.forEach((option) => {
        feeByClass.set(option.className, option);
        classSelect.add(new Option(option.className, option.className));
      });
      classSelect.disabled = false;
      if (preferredClass && feeByClass.has(preferredClass)) classSelect.value = preferredClass;
      if (paymentIntent && (
        paymentIntent.source !== school ||
        paymentIntent.className !== classSelect.value ||
        paymentIntent.feeType !== 'admission' ||
        paymentIntent.paymentMethod !== form.elements.paymentMethod.value
      )) {
        showNotice('Your saved payment does not match the available school or class. Do not pay again; contact the school.', true);
      }
      updateSummary();
      togglePaymentPanels();
      saveDraft();
    } catch (error) {
      if (requestNumber !== classRequestNumber) return;
      classSelect.replaceChildren(new Option('Classes unavailable', ''));
      showNotice(error.message, true);
    }
  }

  function configureQr() {
    const filename = window.PACSchoolPaymentQr[schoolSelect.value];
    qrAvailable = false;
    qrImage.hidden = true;
    qrImage.removeAttribute('src');
    qrError.hidden = Boolean(filename) || !schoolSelect.value;
    if (filename) {
      qrImage.alt = schoolSelect.selectedOptions[0].textContent + ' UPI payment QR code';
      qrImage.src = '../../assets/images/SCHOOLS/' + filename;
    } else if (schoolSelect.value) {
      qrError.textContent = 'The school QR code is unavailable. Use a payment app or contact the school.';
    }
    togglePaymentPanels();
  }

  function buildPaymentUrl(intent) {
    const params = new URLSearchParams({
      pa: intent.upiId,
      pn: intent.sourceName,
      tr: intent.paymentReference,
      tn: `Admission fee - ${intent.className}`,
      am: Number(intent.amount).toFixed(2),
      cu: 'INR'
    });
    const appScheme = {
      'Google Pay': 'tez',
      PhonePe: 'phonepe',
      Paytm: 'paytmmp'
    }[intent.paymentMethod];
    return `${appScheme}://upi/pay?${params.toString()}`;
  }

  function togglePaymentPanels() {
    const method = form.elements.paymentMethod.value;
    upiPanel.hidden = !['Google Pay', 'PhonePe', 'Paytm'].includes(method);
    cashNote.hidden = method !== 'Cash';
    utrField.hidden = !paymentIntent || !['Google Pay', 'PhonePe', 'Paytm'].includes(method);
    utrInput.required = !utrField.hidden;
    const fee = feeByClass.get(classSelect.value);
    const validFee = fee && fee.admissionFee != null && Number.isFinite(Number(fee.admissionFee)) && Number(fee.admissionFee) > 0;
    qrPanel.hidden = Boolean(paymentIntent && !qrClaim);
    qrImage.hidden = !qrAvailable || !validFee || Boolean(qrClaim);
    if (qrClaim) qrError.hidden = true;
    const qrInstructions = document.getElementById('admission-qr-instructions');
    if (qrInstructions) qrInstructions.hidden = true;
    qrPaid.hidden = Boolean(paymentIntent && !qrClaim);
    qrPaid.disabled = paymentBusy || (!qrClaim && (!qrAvailable || !validFee));
    qrPaid.textContent = qrClaim ? (paymentIntent ? 'Refresh QR payment request' : 'Continue QR payment') : 'I paid using QR';
    openUpiButton.disabled = paymentBusy || Boolean(qrClaim);
    document.getElementById('payment-reference').hidden = !paymentIntent;
    if (paymentIntent) {
      document.getElementById('payment-reference').textContent =
        `Payment reference: ${paymentIntent.paymentReference}. Payment status remains pending until verified.`;
      openUpiButton.textContent = 'Open selected UPI app';
    }
  }

  function validateForm() {
    if (!form.reportValidity()) return false;
    if (!feeByClass.has(classSelect.value)) {
      showNotice('Select a class available for this school.', true);
      classSelect.focus();
      return false;
    }
    const method = form.elements.paymentMethod.value;
    if (!method) {
      showNotice('Choose a payment method.', true);
      return false;
    }
    if (method !== 'Cash' && (!paymentIntent || paymentIntent.paymentMethod !== method)) {
      showNotice('Create the UPI payment request before submitting.', true);
      return false;
    }
    if (method !== 'Cash' && (paymentIntent.source !== schoolSelect.value || paymentIntent.className !== classSelect.value ||
        (qrClaim && Number(paymentIntent.amount) !== Number(qrClaim.amount)))) {
      showNotice('The payment does not match this school, class, or fee. Do not pay again; contact the school.', true);
      return false;
    }
    if (method !== 'Cash' && !utrInput.value.trim()) {
      showNotice('Enter the UTR / UPI transaction reference.', true);
      utrInput.focus();
      return false;
    }
    return true;
  }

  async function openPaymentApp() {
    if (paymentBusy || qrClaim) return;
    const method = form.elements.paymentMethod.value;
    if (!method || method === 'Cash') {
      showNotice('Choose Google Pay, PhonePe, or Paytm first.', true);
      return;
    }
    if (!classSelect.value || !feeByClass.has(classSelect.value)) {
      showNotice('Select the school and admission class first.', true);
      return;
    }
    if (paymentIntent && paymentIntent.paymentMethod === method) {
      window.location.href = buildPaymentUrl(paymentIntent);
      return;
    }
    paymentBusy = true;
    pendingSelection = { school: schoolSelect.value, className: classSelect.value, paymentMethod: method };
    togglePaymentPanels();
    openUpiButton.textContent = 'Preparing payment…';
    try {
      paymentIntent = await window.PACNativeForms.request('createPaymentIntent', {
        source: schoolSelect.value,
        className: classSelect.value,
        feeType: 'admission',
        paymentMethod: method
      });
      saveDraft();
      togglePaymentPanels();
      window.location.href = buildPaymentUrl(paymentIntent);
    } catch (error) {
      showNotice(error.message, true);
      openUpiButton.textContent = 'Create payment request and open app';
    } finally {
      paymentBusy = false;
      pendingSelection = null;
      togglePaymentPanels();
    }
  }

  async function continueQrPayment() {
    if (paymentBusy) return;
    const method = form.elements.paymentMethod.value;
    const fee = feeByClass.get(classSelect.value);
    if (!qrClaim) {
      if (!['Google Pay', 'PhonePe', 'Paytm'].includes(method) || !qrAvailable || !fee || fee.admissionFee == null ||
          !Number.isFinite(Number(fee.admissionFee)) || Number(fee.admissionFee) <= 0) {
        showNotice('Select the school, class, and UPI app and wait for the QR code and fee to load.', true);
        return;
      }
      qrClaim = { school: schoolSelect.value, className: classSelect.value, paymentMethod: method, amount: Number(fee.admissionFee) };
    }
    paymentBusy = true;
    togglePaymentPanels();
    try {
      saveDraft();
      const intent = await window.PACNativeForms.request('createPaymentIntent', {
        source: qrClaim.school, className: qrClaim.className, feeType: 'admission', paymentMethod: qrClaim.paymentMethod
      });
      if (intent.source !== qrClaim.school || intent.className !== qrClaim.className ||
          intent.feeType !== 'admission' || intent.paymentMethod !== qrClaim.paymentMethod ||
          Number(intent.amount) !== qrClaim.amount) {
        throw new Error('The admission fee or payment details have changed. Contact the school before submitting.');
      }
      paymentIntent = intent;
      saveDraft();
      showNotice('Enter the UTR and submit the application. Payment remains pending verification.', false);
    } catch (error) {
      paymentIntent = null;
      showNotice((error.message || 'Unable to prepare QR payment verification.') + ' Do not pay again; contact the school if the issue persists.', true);
    } finally {
      paymentBusy = false;
      togglePaymentPanels();
    }
  }

  function submitApplication(event) {
    event.preventDefault();
    if (paymentBusy) return;
    if (!validateForm()) return;

    saveDraft();
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
    setProgress('submit');
    const draft = readDraft();
    const method = form.elements.paymentMethod.value;
    const payload = {
      submissionId: draft.submissionId || createSubmissionId(),
      school: schoolSelect.value,
      fullName: form.elements.fullName.value.trim(),
      fatherName: form.elements.fatherName.value.trim(),
      motherName: form.elements.motherName.value.trim(),
      dateOfBirth: form.elements.dateOfBirth.value,
      gender: form.elements.gender.value,
      aadhaar: form.elements.aadhaar.value,
      caste: form.elements.caste.value,
      className: classSelect.value,
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim(),
      address: form.elements.address.value.trim(),
      paymentMethod: method,
      paymentReference: paymentIntent ? paymentIntent.paymentReference : '',
      utr: method === 'Cash' ? '' : utrInput.value.trim()
    };

    window.PACNativeForms.request('submitAdmission', payload).then((result) => {
      sessionStorage.removeItem(storageKey);
      submitButton.textContent = 'Application submitted';
      form.style.display = 'none';
      resultPanel.hidden = false;
      resultPanel.innerHTML = '';
      const heading = document.createElement('h3');
      heading.textContent = 'Application submitted';
      const details = document.createElement('p');
      details.textContent = `${result.studentName}’s application (${result.applicationId}) was received. Payment status: ${result.paymentStatus}. Application status: ${result.applicationStatus}.`;
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.textContent = 'Close';
      closeButton.className = 'primary-button';
      closeButton.addEventListener('click', () => window.location.href = '../../index.html');
      resultPanel.append(heading, details, closeButton);
      showNotice('Your application has been saved successfully.', false);
      window.setTimeout(() => { window.location.href = 'school.html#home'; }, 700);
      resultPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }).catch((error) => {
      showNotice(error.message, true);
      submitButton.disabled = false;
      submitButton.textContent = 'Submit application';
    });
  }

  simplifyPaymentChoices();
  restoreDraft();
  const requestedSchool = qrClaim ? qrClaim.school : paymentIntent ? paymentIntent.source : params.get('school') || schoolSelect.value;
  if (['bokakhat', 'brahmaputra', 'mohuramukh'].includes(requestedSchool)) schoolSelect.value = requestedSchool;
  const savedClass = readDraft().values && readDraft().values.className;
  const preferredClass = qrClaim ? qrClaim.className : paymentIntent ? paymentIntent.className : params.get('class') || savedClass || form.elements.className.value;
  loadClasses(schoolSelect.value, preferredClass);
  configureQr();
  togglePaymentPanels();
  updateSummary();

  schoolSelect.addEventListener('change', () => {
    const locked = qrClaim || paymentIntent || pendingSelection;
    if (locked) {
      schoolSelect.value = locked.school || locked.source;
      updateSummary();
      showNotice('Complete the existing payment before changing school. Do not pay again.', true);
      saveDraft();
      return;
    }
    paymentIntent = null;
    loadClasses(schoolSelect.value, '');
    configureQr();
    togglePaymentPanels();
    saveDraft();
  });
  classSelect.addEventListener('change', () => {
    const locked = qrClaim || paymentIntent || pendingSelection;
    if (locked) {
      classSelect.value = locked.className;
      updateSummary();
      showNotice('Complete the existing payment before changing class. Do not pay again.', true);
      saveDraft();
      return;
    }
    paymentIntent = null;
    updateSummary();
    togglePaymentPanels();
    saveDraft();
  });
  form.addEventListener('input', () => {
    updateSummary();
    saveDraft();
  });
  form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => radio.addEventListener('change', () => {
    const locked = qrClaim || paymentIntent || pendingSelection;
    if (locked) {
      form.querySelectorAll('input[name="paymentMethod"]').forEach((option) => { option.checked = option.value === locked.paymentMethod; });
      showNotice('Complete the existing payment before changing method. Do not pay again.', true);
      saveDraft();
      return;
    }
    paymentIntent = null;
    togglePaymentPanels();
    saveDraft();
    setProgress(radio.checked ? 'payment' : 'details');
  }));
  form.addEventListener('submit', submitApplication);
  openUpiButton.addEventListener('click', openPaymentApp);
  qrPaid.addEventListener('click', continueQrPayment);
  qrImage.addEventListener('load', () => { qrAvailable = true; togglePaymentPanels(); });
  qrImage.addEventListener('error', () => {
    qrAvailable = false;
    qrError.textContent = 'The school QR code could not be loaded. Use a payment app or contact the school.';
    qrError.hidden = false;
    togglePaymentPanels();
  });
  form.elements.fullName.addEventListener('input', updateSummary);
})();
