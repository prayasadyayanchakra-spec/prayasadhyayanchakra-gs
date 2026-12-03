(function () {
  const form = document.getElementById('request-form');
  if (!form) return;

  const query = new URLSearchParams(location.search);
  const source = query.get('source') || '';
  if (source.toLowerCase().replace(/^school-/, '') === 'chitrakala') {
    location.replace('bokakhat-chitrakala-bidyalay/chitrakala.html');
    return;
  }
  const itemId = query.get('itemId') || '';
  const itemName = query.get('itemName') || '';
  const isOrder = Boolean(itemId || source.includes('bookstore'));
  const classSelect = document.getElementById('request-class');
  const feeTypeSelect = document.getElementById('request-fee-type');
  const feeFields = document.getElementById('fee-fields');
  const feePayment = document.getElementById('fee-payment');
  const notice = document.getElementById('request-notice');
  const resultPanel = document.getElementById('request-result');
  const submitButton = document.getElementById('submit-request');
  const storageKey = `pac-request-${source}-${itemId || 'fee'}-v1`;
  const fees = new Map();
  let paymentIntent = null;
  let submissionId = '';

  function showNotice(message, error) {
    notice.textContent = message;
    notice.className = `notice is-visible ${error ? 'is-error' : 'is-success'}`;
  }

  function newSubmissionId() {
    return window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : `PAC-${Date.now()}-${Math.random().toString(36).slice(2, 18)}`;
  }

  function restoreDraft() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(storageKey) || '{}');
      submissionId = draft.submissionId || newSubmissionId();
      paymentIntent = draft.paymentIntent || null;
      if (draft.values) {
        Object.entries(draft.values).forEach(([name, value]) => {
          const field = form.elements.namedItem(name);
          if (!field) return;
          if (field instanceof RadioNodeList) {
            Array.from(field).forEach((radio) => { radio.checked = radio.value === value; });
          } else if (name !== 'className' && name !== 'feeType') {
            field.value = value;
          }
        });
      }
    } catch (error) {
      sessionStorage.removeItem(storageKey);
      submissionId = newSubmissionId();
    }
  }

  function saveDraft() {
    const values = Object.fromEntries(new FormData(form).entries());
    sessionStorage.setItem(storageKey, JSON.stringify({ values, submissionId, paymentIntent }));
  }

  function selectedFee() {
    const option = fees.get(classSelect.value);
    if (!option) return null;
    const type = feeTypeSelect.value;
    return type === 'monthly' ? option.monthlyFee : type === 'admission' ? option.admissionFee : option.yearlyFee;
  }

  function updateSummary() {
    const sourceLabel = document.getElementById('summary-source');
    const classLabel = document.getElementById('summary-class');
    const amountLabel = document.getElementById('summary-amount');
    if (sourceLabel) sourceLabel.textContent = window.requestSourceName || source;
    const amount = selectedFee();
    classLabel.textContent = classSelect.value && feeTypeSelect.value ? `${classSelect.value} · ${feeTypeSelect.options[feeTypeSelect.selectedIndex].text}` : '—';
    amountLabel.textContent = amount == null ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
  }

  function renderFeeTypes(option) {
    feeTypeSelect.replaceChildren(new Option('Select fee type', ''));
    [
      ['monthly', 'Monthly fee', option.monthlyFee],
      ['yearly', 'Yearly fee', option.yearlyFee],
      ['admission', 'Admission fee', option.admissionFee]
    ].forEach(([value, label, amount]) => {
      if (amount != null) feeTypeSelect.add(new Option(label, value));
    });
    feeTypeSelect.disabled = feeTypeSelect.options.length < 2;
  }

  function updatePaymentPanels() {
    const method = form.elements.paymentMethod.value;
    const isUpi = ['Google Pay', 'PhonePe', 'Paytm'].includes(method);
    document.getElementById('upi-panel').hidden = !isUpi;
    document.getElementById('cash-note').hidden = method !== 'Cash';
    document.getElementById('utr-field').hidden = !paymentIntent || !isUpi;
    document.getElementById('request-utr').required = Boolean(paymentIntent && isUpi);
    const ref = document.getElementById('payment-reference');
    ref.hidden = !paymentIntent;
    if (paymentIntent) {
      ref.textContent = `Payment reference: ${paymentIntent.paymentReference}. Status will be pending verification.`;
      document.getElementById('open-upi').textContent = 'Open selected UPI app';
    }
  }

  function paymentUrl(intent) {
    const params = new URLSearchParams({
      pa: intent.upiId,
      pn: intent.sourceName,
      tr: intent.paymentReference,
      tn: `Fee payment - ${intent.className}`,
      am: Number(intent.amount).toFixed(2),
      cu: 'INR'
    });
    const scheme = { 'Google Pay': 'tez', PhonePe: 'phonepe', Paytm: 'paytmmp' }[intent.paymentMethod];
    return `${scheme}://upi/pay?${params}`;
  }

  async function loadFees() {
    classSelect.disabled = true;
    feeTypeSelect.disabled = true;
    classSelect.replaceChildren(new Option('Loading classes…', ''));
    try {
      const result = await window.PACNativeForms.request('nativeFeeOptions', { source });
      window.requestSourceName = result.sourceName;
      result.classes.forEach((option) => fees.set(option.className, option));
      classSelect.replaceChildren(new Option('Select class', ''));
      result.classes.forEach((option) => classSelect.add(new Option(option.className, option.className)));
      classSelect.disabled = false;
      document.getElementById('summary-source').textContent = result.sourceName;
      feePayment.hidden = false;
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || '{}');
      const requestedClass = query.get('class');
      const requestedFeeType = query.get('feeType');
      const preferredClass = requestedClass || (saved.values && saved.values.className);
      if (preferredClass && fees.has(preferredClass)) {
        classSelect.value = preferredClass;
        renderFeeTypes(fees.get(classSelect.value));
        const preferredFeeType = requestedFeeType || (saved.values && saved.values.feeType);
        if (Array.from(feeTypeSelect.options).some((option) => option.value === preferredFeeType)) feeTypeSelect.value = preferredFeeType;
      } else {
        feeTypeSelect.replaceChildren(new Option('Select fee type', ''));
      }
      const sourceKey = source.replace(/^school-/, '');
      if (paymentIntent && (
        paymentIntent.source !== sourceKey ||
        paymentIntent.className !== classSelect.value ||
        paymentIntent.feeType !== feeTypeSelect.value ||
        paymentIntent.paymentMethod !== form.elements.paymentMethod.value
      )) {
        paymentIntent = null;
        showNotice('Your previous payment request no longer matches this selection. Create a new request before submitting.', true);
      }
      updateSummary();
      updatePaymentPanels();
      saveDraft();
    } catch (error) {
      showNotice(error.message, true);
    }
  }

  function configurePage() {
    if (isOrder) {
      document.title = 'Book Order | PRAYAS';
      document.getElementById('page-title').textContent = 'Place your order';
      document.getElementById('page-description').textContent = 'Send your order request to the school. The school will confirm availability and payment details.';
      document.getElementById('item-summary').hidden = false;
      document.getElementById('item-summary').textContent = itemName ? `${itemName} (${itemId})` : `Item: ${itemId || 'Selected item'}`;
      document.getElementById('quantity-field').hidden = false;
      document.getElementById('address-field').querySelector('#address-required').hidden = false;
      document.getElementById('address-optional').hidden = true;
      form.elements.address.required = true;
      submitButton.textContent = 'Submit order request';
      feeFields.hidden = true;
      feePayment.hidden = true;
      feeFields.querySelectorAll('select').forEach((field) => { field.disabled = true; });
      feePayment.querySelectorAll('input, select, button').forEach((field) => { field.disabled = true; });
    } else {
      document.title = 'Fee Payment | PRAYAS';
      document.getElementById('page-title').textContent = 'Complete your fee payment';
      document.getElementById('page-description').textContent = 'Confirm the class and fee from the current published fee structure, then submit payment details.';
      form.elements.address.required = false;
      document.getElementById('address-required').hidden = true;
      document.getElementById('address-optional').hidden = false;
      feeFields.hidden = false;
      feePayment.hidden = true;
      submitButton.textContent = 'Submit fee request';
    }
  }

  async function openUpiApp() {
    const method = form.elements.paymentMethod.value;
    if (!method || method === 'Cash' || !classSelect.value || !feeTypeSelect.value) {
      showNotice('Select a class, fee type, and UPI payment method first.', true);
      return;
    }
    const button = document.getElementById('open-upi');
    if (paymentIntent && paymentIntent.paymentMethod === method) {
      location.href = paymentUrl(paymentIntent);
      return;
    }
    button.disabled = true;
    try {
      paymentIntent = await window.PACNativeForms.request('createPaymentIntent', {
        source,
        className: classSelect.value,
        feeType: feeTypeSelect.value,
        paymentMethod: method
      });
      saveDraft();
      updatePaymentPanels();
      location.href = paymentUrl(paymentIntent);
    } catch (error) {
      showNotice(error.message, true);
      button.disabled = false;
    }
  }

  async function submitRequest(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const method = form.elements.paymentMethod.value;
    if (!isOrder && (!classSelect.value || !feeTypeSelect.value || selectedFee() == null)) {
      showNotice('Select a class and fee type with an available amount.', true);
      return;
    }
    if (!isOrder && method !== 'Cash' && (!paymentIntent || paymentIntent.paymentMethod !== method || !form.elements.utr.value.trim())) {
      showNotice('Create the UPI payment request and enter its UTR before submitting.', true);
      return;
    }
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
    const payload = {
      submissionId,
      requestType: isOrder ? 'order' : 'fee',
      source,
      itemId,
      itemName,
      quantity: isOrder ? Number(form.elements.quantity.value) : 1,
      fullName: form.elements.fullName.value.trim(),
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim(),
      address: form.elements.address.value.trim(),
      className: isOrder ? '' : classSelect.value,
      feeType: isOrder ? '' : feeTypeSelect.value,
      paymentMethod: isOrder ? '' : method,
      paymentReference: paymentIntent ? paymentIntent.paymentReference : '',
      utr: isOrder || method === 'Cash' ? '' : form.elements.utr.value.trim()
    };
    try {
      const result = await window.PACNativeForms.request('submitWebsiteRequest', payload);
      sessionStorage.removeItem(storageKey);
      submitButton.textContent = isOrder ? 'Order request submitted' : 'Fee request submitted';
      form.style.display = 'none';
      resultPanel.hidden = false;
      const requestType = isOrder ? 'Order request' : 'Fee request';
      resultPanel.innerHTML = '';
      const heading = document.createElement('h3');
      heading.textContent = `${requestType} submitted`;
      const details = document.createElement('p');
      details.textContent = `${requestType} ${result.requestId} submitted. Payment status: ${result.paymentStatus}.`;
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.textContent = 'Close';
      closeButton.className = 'primary-button';
      closeButton.addEventListener('click', () => window.close());
      resultPanel.append(heading, details, closeButton);
      showNotice('Your request was recorded successfully.', false);
    } catch (error) {
      showNotice(error.message, true);
      submitButton.disabled = false;
      submitButton.textContent = isOrder ? 'Submit order request' : 'Submit fee request';
    }
  }

  restoreDraft();
  configurePage();
  if (!isOrder) loadFees();
  classSelect.addEventListener('change', () => {
    paymentIntent = null;
    fees.has(classSelect.value) ? renderFeeTypes(fees.get(classSelect.value)) : feeTypeSelect.replaceChildren(new Option('Select fee type', ''));
    updateSummary();
    updatePaymentPanels();
    saveDraft();
  });
  feeTypeSelect.addEventListener('change', () => { paymentIntent = null; updateSummary(); updatePaymentPanels(); saveDraft(); });
  form.querySelectorAll('input[name="paymentMethod"]').forEach((radio) => radio.addEventListener('change', () => {
    paymentIntent = null;
    updatePaymentPanels();
    saveDraft();
  }));
  form.addEventListener('input', saveDraft);
  form.addEventListener('submit', submitRequest);
  document.getElementById('open-upi').addEventListener('click', openUpiApp);
})();
