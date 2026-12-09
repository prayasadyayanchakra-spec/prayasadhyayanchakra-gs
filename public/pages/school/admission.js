(function () {
  const form = document.getElementById('admission-form');
  if (!form) return;

  const schoolSelect = document.getElementById('admission-school');
  const classSelect = document.getElementById('admission-class');
  const notice = document.getElementById('admission-notice');
  const upiPanel = document.getElementById('upi-panel');
  const cashNote = document.getElementById('cash-note');
  const paymentOptions = document.querySelector('.payment-options');
  const admissionExemptionNote = document.getElementById('admission-exemption-note');
  const utrField = document.getElementById('utr-field');
  const utrInput = document.getElementById('utr');
  const qrPanel = document.getElementById('admission-qr');
  const qrImage = document.getElementById('admission-qr-image');
  const qrError = document.getElementById('admission-qr-error');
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
  let admissionFeeExempt = false;
  let exemptionCheckTimer = 0;
  let exemptionCheckNumber = 0;
  let lastExemptionIdentity = '';

  function simplifyPaymentChoices() {
    form.querySelectorAll('.payment-option').forEach((option) => {
      const radio = option.querySelector('input[name="paymentMethod"]');
      const icon = option.querySelector('.payment-icon');
      if (!radio || !icon) return;
      option.setAttribute('aria-label', radio.value === 'Cash' ? 'CASH IN SCHOOL' : radio.value);
      if (radio.value === 'Cash') option.classList.add('cash-option');
    });

    document.querySelectorAll('#upi-panel > p').forEach((element) => { element.hidden = true; });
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
    const hasUtr = Boolean(draft.values.utr && draft.values.utr.trim());
    if (!hasUtr) {
      paymentIntent = null;
      qrClaim = null;
      form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => { radio.checked = false; });
    }
    const locked = hasUtr ? (qrClaim || paymentIntent) : null;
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
    document.getElementById('summary-fee').textContent = admissionFeeExempt ? 'Exempt — Prayas Student' : selected && selected.admissionFee != null
      ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(selected.admissionFee)
      : '—';
  }

  async function checkAdmissionExemption(force) {
    const identity = {
      school: schoolSelect.value,
      fullName: form.elements.fullName.value.trim(),
      fatherName: form.elements.fatherName.value.trim(),
      dateOfBirth: form.elements.dateOfBirth.value
    };
    if (!identity.school || !identity.fullName || !identity.fatherName || !identity.dateOfBirth) {
      admissionFeeExempt = false;
      admissionExemptionNote.hidden = true;
      paymentOptions.hidden = false;
      updateSummary();
      togglePaymentPanels();
      return false;
    }
    if (paymentIntent || utrInput.value.trim()) return false;
    const identityKey = [identity.school, identity.fullName.toLowerCase(), identity.fatherName.toLowerCase(), identity.dateOfBirth].join('|');
    if (!force && identityKey === lastExemptionIdentity) return admissionFeeExempt;
    const checkNumber = ++exemptionCheckNumber;
    const result = await window.PACNativeForms.request('checkAdmissionFeeExemption', identity);
    if (checkNumber !== exemptionCheckNumber) return false;
    lastExemptionIdentity = identityKey;
    admissionFeeExempt = Boolean(result.exempt);
    admissionExemptionNote.hidden = !admissionFeeExempt;
    paymentOptions.hidden = admissionFeeExempt;
    if (admissionFeeExempt) {
      form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => { radio.checked = false; });
      paymentIntent = null;
      qrClaim = null;
      utrInput.value = '';
    }
    updateSummary();
    togglePaymentPanels();
    return admissionFeeExempt;
  }

  function scheduleAdmissionExemptionCheck() {
    window.clearTimeout(exemptionCheckTimer);
    exemptionCheckNumber += 1;
    if (paymentIntent || utrInput.value.trim()) return;
    exemptionCheckTimer = window.setTimeout(() => {
      checkAdmissionExemption(false).catch((error) => {
        admissionFeeExempt = false;
        admissionExemptionNote.hidden = true;
        paymentOptions.hidden = false;
        updateSummary();
        togglePaymentPanels();
        console.warn('Admission fee exemption could not be checked:', error);
      });
    }, 350);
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
        paymentIntent.paymentMethod !== (form.querySelector('input[name="paymentMethod"]:checked')?.value || '')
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

  function togglePaymentPanels() {
    if (admissionFeeExempt) {
      paymentOptions.hidden = true;
      admissionExemptionNote.hidden = false;
      upiPanel.hidden = true;
      cashNote.hidden = true;
      utrField.hidden = true;
      utrInput.required = false;
      qrPanel.hidden = true;
      return;
    }
    paymentOptions.hidden = false;
    admissionExemptionNote.hidden = true;
    const method = form.querySelector('input[name="paymentMethod"]:checked')?.value || '';
    const isUpi = ['Google Pay', 'PhonePe', 'Paytm'].includes(method);
    upiPanel.hidden = !isUpi;
    cashNote.hidden = method !== 'Cash';
    utrField.hidden = !paymentIntent || !['Google Pay', 'PhonePe', 'Paytm'].includes(method);
    utrInput.required = !utrField.hidden;
    const fee = feeByClass.get(classSelect.value);
    const validFee = fee && fee.admissionFee != null && Number.isFinite(Number(fee.admissionFee)) && Number(fee.admissionFee) > 0;
    qrPanel.hidden = !isUpi;
    qrImage.hidden = !qrAvailable || !validFee;
    if (qrClaim) qrError.hidden = true;
    document.getElementById('payment-reference').hidden = !paymentIntent;
    if (paymentIntent) {
      document.getElementById('payment-reference').textContent =
        `Payment reference: ${paymentIntent.paymentReference}. Payment status remains pending until verified.`;
    }
  }

  function validateForm() {
    if (!form.reportValidity()) return false;
    if (!feeByClass.has(classSelect.value)) {
      showNotice('Select a class available for this school.', true);
      classSelect.focus();
      return false;
    }
    if (admissionFeeExempt) return true;
    const method = form.querySelector('input[name="paymentMethod"]:checked')?.value || '';
    if (!method) {
      showNotice('Choose a payment method.', true);
      return false;
    }
    if (method !== 'Cash' && paymentIntent && paymentIntent.paymentMethod !== method) {
      showNotice('The selected payment method does not match the payment request.', true);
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

  async function continueQrPayment() {
    if (paymentBusy) return;
    const method = form.querySelector('input[name="paymentMethod"]:checked')?.value || '';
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

  async function submitApplication(event) {
    event.preventDefault();
    if (paymentBusy) return;
    try {
      await checkAdmissionExemption(true);
    } catch (error) {
      showNotice('The student fee exemption could not be verified. Please try again or contact the school.', true);
      return;
    }
    if (!validateForm()) return;
    const method = admissionFeeExempt ? 'EXEMPT' : form.querySelector('input[name="paymentMethod"]:checked')?.value || '';
    if (method !== 'Cash' && method !== 'EXEMPT' && !paymentIntent) {
      await continueQrPayment();
      if (!paymentIntent || !validateForm()) return;
    }

    saveDraft();
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
    setProgress('submit');
    const draft = readDraft();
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
      utr: method === 'Cash' || method === 'EXEMPT' ? '' : utrInput.value.trim()
    };

    window.PACNativeForms.request('submitAdmission', payload).then((result) => {
      sessionStorage.removeItem(storageKey);
      submitButton.textContent = 'Application submitted';
      form.querySelectorAll('input, select, textarea, button').forEach((field) => { field.disabled = true; });
      resultPanel.hidden = false;
      resultPanel.innerHTML = '';
      const heading = document.createElement('h3');
      heading.textContent = 'Application submitted';
      const details = document.createElement('p');
      details.textContent = `${result.studentName}’s application (${result.applicationId}) was received. Payment status: ${result.paymentStatus}. Application status: ${result.applicationStatus}.`;
      resultPanel.append(heading, details);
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
    admissionFeeExempt = false;
    lastExemptionIdentity = '';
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
  ['fullName', 'fatherName', 'dateOfBirth'].forEach((name) => {
    form.elements[name].addEventListener('input', scheduleAdmissionExemptionCheck);
    form.elements[name].addEventListener('change', scheduleAdmissionExemptionCheck);
  });
  schoolSelect.addEventListener('change', scheduleAdmissionExemptionCheck);
  form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => radio.addEventListener('change', () => {
    const locked = (paymentIntent && utrInput.value.trim() ? paymentIntent : null) || pendingSelection;
    if (locked) {
      form.querySelectorAll('input[name="paymentMethod"]').forEach((option) => { option.checked = option.value === locked.paymentMethod; });
      showNotice('Complete the existing payment before changing method. Do not pay again.', true);
      saveDraft();
      return;
    }
    paymentIntent = null;
    qrClaim = null;
    utrInput.value = '';
    togglePaymentPanels();
    saveDraft();
    setProgress(radio.checked ? 'payment' : 'details');
  }));
  form.addEventListener('submit', submitApplication);
  qrImage.addEventListener('load', () => { qrAvailable = true; togglePaymentPanels(); });
  qrImage.addEventListener('error', () => {
    qrAvailable = false;
    qrError.textContent = 'The school QR code could not be loaded. Use a payment app or contact the school.';
    qrError.hidden = false;
    togglePaymentPanels();
  });
  form.elements.fullName.addEventListener('input', updateSummary);
})();
