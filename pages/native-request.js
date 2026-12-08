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
  const isBookRallyOrder = isOrder && source.toLowerCase() === 'book-rally';
  const isPublicationsOrder = isOrder && ['publications-prayas', 'publications-other'].includes(source.toLowerCase());
  const classSelect = document.getElementById('request-class');
  const feeTypeSelect = document.getElementById('request-fee-type');
  const feeFields = document.getElementById('fee-fields');
  const feePayment = document.getElementById('fee-payment');
  const bookRallyPayment = document.getElementById('book-rally-payment');
  const publicationsPayment = document.getElementById('publications-payment');
  const orderQuantity = document.getElementById('request-quantity');
  const notice = document.getElementById('request-notice');
  const resultPanel = document.getElementById('request-result');
  const submitButton = document.getElementById('submit-request');
  const storageKey = `pac-request-${source}-${itemId || 'fee'}-v1`;
  const fees = new Map();
  let paymentIntent = null;
  let orderQuote = null;
  let quoteRequestNumber = 0;
  let paymentBusy = false;
  let qrClaim = false;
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

  function orderPaymentUrl(intent) {
    const params = new URLSearchParams({
      pa: intent.upiId,
      pn: intent.sourceName,
      tr: intent.paymentReference,
      tn: `Book order - ${intent.itemName}`,
      am: Number(intent.amount).toFixed(2),
      cu: 'INR'
    });
    const scheme = { 'Google Pay': 'tez', PhonePe: 'phonepe', Paytm: 'paytmmp' }[intent.paymentMethod];
    return `${scheme}://upi/pay?${params.toString()}`;
  }

  function publicationsPaymentUrl(intent) {
    const params = new URLSearchParams({
      pa: intent.upiId,
      pn: intent.sourceName,
      tr: intent.paymentReference,
      tn: `Book order ${intent.itemName}`,
      am: Number(intent.amount).toFixed(2),
      cu: 'INR'
    });
    const uri = `upi://pay?${params.toString()}`;
    if (!/^[\x00-\x7F]*$/.test(uri)) throw new Error('The UPI payment details could not be encoded.');
    return uri;
  }

  function renderPublicationsQr(intent) {
    if (typeof window.qrcode !== 'function') throw new Error('The local QR generator could not be loaded. Refresh and try again.');
    const qr = window.qrcode(0, 'M');
    qr.addData(publicationsPaymentUrl(intent), 'Byte');
    qr.make();
    document.getElementById('publications-qr-image').src = qr.createDataURL(6, 0);
  }

  function orderIntentMatches(method) {
    return Boolean(orderQuote && paymentIntent &&
      paymentIntent.itemId === orderQuote.itemId &&
      Number(paymentIntent.quantity) === Number(orderQuote.quantity) &&
      Number(paymentIntent.amount) === Number(orderQuote.amount) &&
      paymentIntent.paymentMethod === method);
  }

  function updateBookRallyPaymentPanels() {
    if (!isBookRallyOrder) return;
    const method = form.elements.orderPaymentMethod.value;
    const prepared = orderIntentMatches(method);
    const qrMode = method === 'UPI QR';
    const createButton = document.getElementById('book-rally-create-payment');
    const qrPanel = document.getElementById('book-rally-qr-panel');
    const qrPaid = document.getElementById('book-rally-qr-paid');
    const utrField = document.getElementById('book-rally-utr-field');
    const utrInput = document.getElementById('book-rally-utr');
    const reference = document.getElementById('book-rally-payment-reference');
    const instructions = document.getElementById('book-rally-payment-instructions');
    createButton.hidden = prepared && qrMode;
    createButton.disabled = paymentBusy || !orderQuote;
    createButton.textContent = prepared ? 'Open selected UPI app' : qrMode ? 'Prepare QR payment' : 'Create payment request and open app';
    qrPanel.hidden = !prepared || !qrMode;
    qrPaid.hidden = !prepared || !qrMode;
    qrPaid.disabled = paymentBusy || qrClaim;
    qrPaid.textContent = qrClaim ? 'QR payment noted' : 'I paid using QR';
    utrField.hidden = !prepared;
    utrInput.required = !utrField.hidden;
    reference.hidden = !prepared;
    reference.textContent = prepared
      ? `Payment reference: ${paymentIntent.paymentReference}. The bank statement must contain an exact credit for this order before it can be processed.`
      : '';
    instructions.textContent = !orderQuote
      ? 'Loading the current book price…'
      : prepared && qrMode
        ? qrClaim ? 'Payment noted. The UTR is checked against the imported Bokakhat bank statement.' : 'Scan and pay the exact total shown above, enter the UTR below, then select I paid using QR.'
        : prepared ? 'Complete payment in the selected app, return here, and enter the UTR.' : 'Prepare a payment request to confirm the amount and reference before paying.';
  }

  async function loadBookRallyOrderQuote() {
    const requestNumber = ++quoteRequestNumber;
    orderQuote = null;
    document.getElementById('book-rally-order-amount').textContent = 'Checking price…';
    document.getElementById('book-rally-order-quantity').textContent = orderQuantity.value || '—';
    updateBookRallyPaymentPanels();
    try {
      const quote = await window.PACNativeForms.request('bookRallyOrderQuote', {
        itemId,
        quantity: Number(orderQuantity.value)
      });
      if (requestNumber !== quoteRequestNumber) return;
      orderQuote = quote;
      document.getElementById('book-rally-book-name').textContent = quote.itemName;
      document.getElementById('book-rally-order-quantity').textContent = String(quote.quantity);
      document.getElementById('book-rally-order-amount').textContent =
        new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(quote.amount);
      if (paymentIntent && !orderIntentMatches(form.elements.orderPaymentMethod.value)) {
        paymentIntent = null;
        qrClaim = false;
        showNotice('The book price or quantity changed. Prepare a new payment request before paying.', true);
      }
      updateBookRallyPaymentPanels();
      saveDraft();
    } catch (error) {
      if (requestNumber !== quoteRequestNumber) return;
      orderQuote = null;
      document.getElementById('book-rally-order-amount').textContent = 'Unavailable';
      showNotice(error.message, true);
      updateBookRallyPaymentPanels();
    }
  }

  function updatePublicationsPaymentPanels() {
    if (!isPublicationsOrder) return;
    const prepared = orderIntentMatches('UPI QR');
    const createButton = document.getElementById('publications-create-payment');
    const qrPanel = document.getElementById('publications-qr-panel');
    const paidButton = document.getElementById('publications-qr-paid');
    const utrField = document.getElementById('publications-utr-field');
    const utrInput = document.getElementById('publications-utr');
    const reference = document.getElementById('publications-payment-reference');
    createButton.hidden = prepared;
    createButton.disabled = paymentBusy || !orderQuote;
    qrPanel.hidden = !prepared;
    paidButton.hidden = !prepared;
    paidButton.disabled = paymentBusy || qrClaim;
    paidButton.textContent = qrClaim ? 'QR payment noted' : 'I paid using QR';
    utrField.hidden = !prepared;
    utrInput.required = prepared;
    reference.hidden = !prepared;
    reference.textContent = prepared
      ? `Payment reference: ${paymentIntent.paymentReference}. The bank statement must contain an exact credit for this order before it can be processed.`
      : '';
    document.getElementById('publications-payment-instructions').textContent = !orderQuote
      ? 'Loading the current book price…'
      : prepared
        ? qrClaim ? 'Payment noted. The UTR will be checked against the Publications bank statement.' : 'Scan and pay the exact total, enter the UTR below, then select I paid using QR.'
        : 'Prepare a QR payment to confirm the amount and create a unique payment reference.';
  }

  async function loadPublicationsOrderQuote() {
    const requestNumber = ++quoteRequestNumber;
    orderQuote = null;
    document.getElementById('publications-order-amount').textContent = 'Checking price…';
    document.getElementById('publications-order-quantity').textContent = orderQuantity.value || '—';
    updatePublicationsPaymentPanels();
    try {
      const quote = await window.PACNativeForms.request('publicationsOrderQuote', {
        source,
        itemId,
        quantity: Number(orderQuantity.value)
      });
      if (requestNumber !== quoteRequestNumber) return;
      orderQuote = quote;
      document.getElementById('publications-book-name').textContent = quote.itemName;
      document.getElementById('publications-order-quantity').textContent = String(quote.quantity);
      document.getElementById('publications-order-amount').textContent =
        new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(quote.amount);
      if (paymentIntent && !orderIntentMatches('UPI QR')) {
        paymentIntent = null;
        qrClaim = false;
        document.getElementById('publications-qr-image').removeAttribute('src');
        showNotice('The book price or quantity changed. Prepare a new QR payment before paying.', true);
      } else if (paymentIntent) {
        renderPublicationsQr(paymentIntent);
      }
      updatePublicationsPaymentPanels();
      saveDraft();
    } catch (error) {
      if (requestNumber !== quoteRequestNumber) return;
      orderQuote = null;
      document.getElementById('publications-order-amount').textContent = 'Unavailable';
      showNotice(error.message, true);
      updatePublicationsPaymentPanels();
    }
  }

  async function preparePublicationsPayment() {
    if (paymentBusy) return;
    if (!orderQuote || Number(orderQuantity.value) !== Number(orderQuote.quantity)) {
      showNotice('Wait for the current book price and total to load.', true);
      return;
    }
    if (orderIntentMatches('UPI QR')) return;
    paymentBusy = true;
    updatePublicationsPaymentPanels();
    try {
      const intent = await window.PACNativeForms.request('createPublicationsOrderPaymentIntent', {
        source,
        itemId,
        quantity: Number(orderQuantity.value)
      });
      if (intent.itemId !== orderQuote.itemId || Number(intent.quantity) !== Number(orderQuote.quantity) ||
          Number(intent.amount) !== Number(orderQuote.amount)) {
        throw new Error('The book price or quantity changed. Check the new total before making payment.');
      }
      renderPublicationsQr(intent);
      paymentIntent = intent;
      qrClaim = false;
      saveDraft();
      updatePublicationsPaymentPanels();
      showNotice('The exact-amount QR is ready. Pay, enter the UTR, then select I paid using QR.', false);
      document.getElementById('publications-qr-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      showNotice(error.message, true);
    } finally {
      paymentBusy = false;
      updatePublicationsPaymentPanels();
    }
  }

  async function prepareBookRallyPayment() {
    if (paymentBusy) return;
    const method = form.elements.orderPaymentMethod.value;
    if (!orderQuote || Number(orderQuantity.value) !== Number(orderQuote.quantity)) {
      showNotice('Wait for the current book price and total to load.', true);
      return;
    }
    if (orderIntentMatches(method)) {
      if (method === 'UPI QR') return;
      location.href = orderPaymentUrl(paymentIntent);
      return;
    }
    paymentBusy = true;
    updateBookRallyPaymentPanels();
    try {
      const intent = await window.PACNativeForms.request('createBookRallyOrderPaymentIntent', {
        itemId,
        quantity: Number(orderQuantity.value),
        paymentMethod: method
      });
      if (intent.itemId !== orderQuote.itemId || Number(intent.quantity) !== Number(orderQuote.quantity) ||
          Number(intent.amount) !== Number(orderQuote.amount)) {
        throw new Error('The book price or quantity changed. Check the new total before making payment.');
      }
      paymentIntent = intent;
      qrClaim = false;
      saveDraft();
      updateBookRallyPaymentPanels();
      if (method === 'UPI QR') {
        showNotice('The QR payment is ready. Pay the exact total, enter the UTR below, then select I paid using QR.', false);
        document.getElementById('book-rally-qr-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        location.href = orderPaymentUrl(intent);
      }
    } catch (error) {
      showNotice(error.message, true);
    } finally {
      paymentBusy = false;
      updateBookRallyPaymentPanels();
    }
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
      document.getElementById('page-description').textContent = isPublicationsOrder
        ? 'Review the exact book total, pay Prayas Publications by QR, and submit your UTR with the order.'
        : 'Send your order request to the school. The school will confirm availability and payment details.';
      document.getElementById('item-summary').hidden = false;
      document.getElementById('item-summary').textContent = itemName ? `${itemName} (${itemId})` : `Item: ${itemId || 'Selected item'}`;
      document.getElementById('quantity-field').hidden = false;
      document.getElementById('address-field').querySelector('#address-required').hidden = false;
      document.getElementById('address-optional').hidden = true;
      form.elements.address.required = true;
      submitButton.textContent = isBookRallyOrder || isPublicationsOrder ? 'Order Now' : 'Submit order request';
      feeFields.hidden = true;
      feePayment.hidden = true;
      feeFields.querySelectorAll('select').forEach((field) => { field.disabled = true; });
      feePayment.querySelectorAll('input, select, button').forEach((field) => { field.disabled = true; });
      bookRallyPayment.hidden = !isBookRallyOrder;
      if (!isBookRallyOrder) bookRallyPayment.querySelectorAll('input, button').forEach((field) => { field.disabled = true; });
      publicationsPayment.hidden = !isPublicationsOrder;
      if (!isPublicationsOrder) publicationsPayment.querySelectorAll('input, button').forEach((field) => { field.disabled = true; });
      if (isBookRallyOrder) {
        document.getElementById('page-description').textContent = 'Review the book total, pay Bokakhat Jatiya Bidyalaya by UPI, and enter the transaction reference to place your order.';
        updateBookRallyPaymentPanels();
      }
      if (isPublicationsOrder) updatePublicationsPaymentPanels();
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
      bookRallyPayment.hidden = true;
      bookRallyPayment.querySelectorAll('input, button').forEach((field) => { field.disabled = true; });
      publicationsPayment.hidden = true;
      publicationsPayment.querySelectorAll('input, button').forEach((field) => { field.disabled = true; });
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
    const orderMethod = isBookRallyOrder ? form.elements.orderPaymentMethod.value : '';
    const publicationMethod = isPublicationsOrder ? form.elements.publicationPaymentMethod.value : '';
    if (isBookRallyOrder && (!orderQuote || Number(orderQuantity.value) !== Number(orderQuote.quantity))) {
      showNotice('Wait for the current book price and total to load.', true);
      return;
    }
    if (isBookRallyOrder && (!orderIntentMatches(orderMethod) || (orderMethod === 'UPI QR' && !qrClaim) ||
        !form.elements.orderUtr.value.trim())) {
      showNotice(orderMethod === 'UPI QR' && !qrClaim
        ? 'Prepare the QR payment, pay the exact total, enter the UTR, and select I paid using QR before ordering.'
        : 'Prepare the UPI payment and enter its UTR before ordering.', true);
      return;
    }
    if (isPublicationsOrder && (!orderQuote || Number(orderQuantity.value) !== Number(orderQuote.quantity))) {
      showNotice('Wait for the current book price and total to load.', true);
      return;
    }
    if (isPublicationsOrder && (!orderIntentMatches(publicationMethod) || !qrClaim ||
        !form.elements.publicationUtr.value.trim())) {
      showNotice(!qrClaim
        ? 'Prepare the QR payment, pay the exact total, enter the UTR, and select I paid using QR before ordering.'
        : 'Enter the UTR from your payment app before ordering.', true);
      return;
    }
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
      paymentMethod: isBookRallyOrder ? orderMethod : isPublicationsOrder ? publicationMethod : isOrder ? '' : method,
      paymentReference: paymentIntent ? paymentIntent.paymentReference : '',
      utr: isBookRallyOrder ? form.elements.orderUtr.value.trim() :
        isPublicationsOrder ? form.elements.publicationUtr.value.trim() :
          isOrder || method === 'Cash' ? '' : form.elements.utr.value.trim()
    };
    try {
      const result = await window.PACNativeForms.request('submitWebsiteRequest', payload);
      sessionStorage.removeItem(storageKey);
      submitButton.textContent = isBookRallyOrder || isPublicationsOrder ? 'Order placed' : isOrder ? 'Order request submitted' : 'Fee request submitted';
      form.style.display = 'none';
      resultPanel.hidden = false;
      const requestType = isBookRallyOrder ? 'Book Rally order' : isPublicationsOrder ? 'Publications order' : isOrder ? 'Order request' : 'Fee request';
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
      submitButton.textContent = isBookRallyOrder || isPublicationsOrder ? 'Order Now' : isOrder ? 'Submit order request' : 'Submit fee request';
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
  form.querySelectorAll('input[name="orderPaymentMethod"]').forEach((radio) => radio.addEventListener('change', () => {
    paymentIntent = null;
    qrClaim = false;
    form.elements.orderUtr.value = '';
    updateBookRallyPaymentPanels();
    saveDraft();
  }));
  form.querySelectorAll('input[name="publicationPaymentMethod"]').forEach((radio) => radio.addEventListener('change', () => {
    paymentIntent = null;
    qrClaim = false;
    form.elements.publicationUtr.value = '';
    document.getElementById('publications-qr-image').removeAttribute('src');
    updatePublicationsPaymentPanels();
    saveDraft();
  }));
  orderQuantity.addEventListener('change', () => {
    if (!isBookRallyOrder && !isPublicationsOrder) return;
    paymentIntent = null;
    qrClaim = false;
    if (isBookRallyOrder) {
      form.elements.orderUtr.value = '';
      loadBookRallyOrderQuote();
    } else {
      form.elements.publicationUtr.value = '';
      document.getElementById('publications-qr-image').removeAttribute('src');
      loadPublicationsOrderQuote();
    }
  });
  form.addEventListener('input', saveDraft);
  form.addEventListener('submit', submitRequest);
  document.getElementById('open-upi').addEventListener('click', openUpiApp);
  document.getElementById('book-rally-create-payment').addEventListener('click', prepareBookRallyPayment);
  document.getElementById('book-rally-qr-paid').addEventListener('click', () => {
    if (!orderIntentMatches('UPI QR')) return;
    qrClaim = true;
    updateBookRallyPaymentPanels();
    form.elements.orderUtr.focus();
  });
  document.getElementById('publications-create-payment').addEventListener('click', preparePublicationsPayment);
  document.getElementById('publications-qr-paid').addEventListener('click', () => {
    if (!orderIntentMatches('UPI QR')) return;
    qrClaim = true;
    updatePublicationsPaymentPanels();
    form.elements.publicationUtr.focus();
  });
  if (isBookRallyOrder) loadBookRallyOrderQuote();
  if (isPublicationsOrder) loadPublicationsOrderQuote();
})();
