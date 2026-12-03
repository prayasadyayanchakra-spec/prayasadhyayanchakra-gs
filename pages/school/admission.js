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
  const submitButton = document.getElementById('submit-application');
  const resultPanel = document.getElementById('application-result');
  const progressItems = Array.from(document.querySelectorAll('[data-progress]'));
  const params = new URLSearchParams(window.location.search);
  const storageKey = 'pac-admission-draft-v1';
  const feeByClass = new Map();
  let paymentIntent = null;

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
    const draft = {
      values,
      submissionId: readDraft().submissionId || createSubmissionId(),
      paymentIntent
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
        paymentIntent = null;
        showNotice('Your previous payment request no longer matches this selection. Create a new request before submitting.', true);
      }
      updateSummary();
      saveDraft();
    } catch (error) {
      classSelect.replaceChildren(new Option('Classes unavailable', ''));
      showNotice(error.message, true);
    }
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
    if (method !== 'Cash' && !utrInput.value.trim()) {
      showNotice('Enter the UTR / UPI transaction reference.', true);
      utrInput.focus();
      return false;
    }
    return true;
  }

  async function openPaymentApp() {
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
    openUpiButton.disabled = true;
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
      openUpiButton.disabled = false;
      openUpiButton.textContent = 'Create payment request and open app';
    }
  }

  function submitApplication(event) {
    event.preventDefault();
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
      resultPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }).catch((error) => {
      showNotice(error.message, true);
      submitButton.disabled = false;
      submitButton.textContent = 'Submit application';
    });
  }

  restoreDraft();
  const requestedSchool = params.get('school') || schoolSelect.value;
  if (['bokakhat', 'brahmaputra', 'mohuramukh'].includes(requestedSchool)) schoolSelect.value = requestedSchool;
  const savedClass = readDraft().values && readDraft().values.className;
  const preferredClass = params.get('class') || savedClass || form.elements.className.value;
  loadClasses(schoolSelect.value, preferredClass);
  togglePaymentPanels();
  updateSummary();

  schoolSelect.addEventListener('change', () => {
    paymentIntent = null;
    loadClasses(schoolSelect.value, '');
    togglePaymentPanels();
    saveDraft();
  });
  classSelect.addEventListener('change', () => {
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
    paymentIntent = null;
    togglePaymentPanels();
    saveDraft();
    setProgress(radio.checked ? 'payment' : 'details');
  }));
  form.addEventListener('submit', submitApplication);
  openUpiButton.addEventListener('click', openPaymentApp);
  form.elements.fullName.addEventListener('input', updateSummary);
})();
