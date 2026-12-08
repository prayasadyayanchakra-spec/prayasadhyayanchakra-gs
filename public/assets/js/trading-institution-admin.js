(function () {
  function initTradingAdmin(prefix, actionPrefix, role, label) {
  const section = document.getElementById(`${prefix}-admin-section`);
  if (!section) return;
  const nav = document.getElementById(`${prefix}-admin-nav`);
  const status = document.getElementById(`${prefix}-status`);
  const bookForm = document.getElementById(`${prefix}-book-form`);
  const ledgerForm = document.getElementById(`${prefix}-ledger-form`);
  const books = document.getElementById(`${prefix}-books`);
  const orders = document.getElementById(`${prefix}-orders`);
  const balances = document.getElementById(`${prefix}-balances`);
  const ledger = document.getElementById(`${prefix}-ledger`);
  const printRequests = prefix === 'publications' ? document.getElementById('publications-print-requests') : null;
  let token = '';
  let submissionId = '';

  function message(text, error) {
    status.textContent = text;
    status.className = `applied-status${error ? ' is-error' : ''}`;
  }

  function newSubmissionId() {
    return window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : `PAC-${Date.now()}-${Math.random().toString(36).slice(2, 18)}`;
  }

  function row(body, values) {
    const result = body.insertRow();
    values.forEach((value) => { result.insertCell().textContent = value === '' || value == null ? '—' : value; });
    return result;
  }

  function empty(body, columns) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = columns;
    cell.textContent = 'No records.';
  }

  async function updateOrder(id, next, button) {
    if (!window.confirm(`Change this order to ${next}?`)) return;
    const currentToken = token;
    button.disabled = true;
    try {
      await window.PACNativeForms.request(`${actionPrefix}UpdateOrder`, { token: currentToken, orderId: id, status: next });
      if (token === currentToken && await load()) message('Order status saved.');
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  }

  async function reviewPrintRequest(id, decision, rateInput, quantityInput, button) {
    if (decision === 'approve' && (!rateInput.reportValidity() || !quantityInput.reportValidity())) return;
    if (!window.confirm(decision === 'approve'
      ? 'Approve this writer request and add the book to the orderable catalogue?'
      : 'Decline this writer print request?')) return;
    const currentToken = token;
    button.disabled = true;
    try {
      const result = await window.PACNativeForms.request('publicationsReviewPrintRequest', {
        token: currentToken,
        requestId: id,
        decision,
        rate: decision === 'approve' ? rateInput.value : '',
        quantity: decision === 'approve' ? quantityInput.value : ''
      });
      if (token === currentToken && await load()) {
        message(decision === 'approve'
          ? `Approved and added to catalogue as ${result.bookId}.`
          : 'Print request declined.');
      }
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  }

  function renderPrintRequests(records) {
    printRequests.replaceChildren();
    if (!records.length) {
      empty(printRequests, 13);
      return;
    }
    records.slice().reverse().forEach((request) => {
      const tr = row(printRequests, [
        request[0], request[2], request[6], request[3], request[4], request[5],
        request[7], request[9], request[10]
      ]);
      const linkCell = tr.insertCell(7);
      try {
        const manuscript = new URL(request[8]);
        if (manuscript.protocol !== 'https:') throw new Error('Unsupported manuscript URL');
        const link = document.createElement('a');
        link.href = manuscript.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Open manuscript';
        linkCell.appendChild(link);
      } catch (error) {
        linkCell.textContent = 'Invalid link';
      }
      const statusCell = tr.cells[9];
      if (request[10] !== 'PENDING REVIEW') {
        tr.insertCell().textContent = '—';
        tr.insertCell().textContent = '—';
        tr.insertCell().textContent = request[13] ? `Added as ${request[13]}` : '—';
        return;
      }
      statusCell.textContent = request[10];
      const rateInput = document.createElement('input');
      rateInput.type = 'number';
      rateInput.min = '0.01';
      rateInput.max = '100000000';
      rateInput.step = '0.01';
      rateInput.required = true;
      rateInput.placeholder = 'Sale rate';
      rateInput.setAttribute('aria-label', `Sale rate for ${request[6]}`);
      tr.insertCell().appendChild(rateInput);
      const quantityInput = document.createElement('input');
      quantityInput.type = 'number';
      quantityInput.min = '1';
      quantityInput.max = '1000000';
      quantityInput.step = '1';
      quantityInput.required = true;
      quantityInput.value = request[9];
      quantityInput.setAttribute('aria-label', `Available print quantity for ${request[6]}`);
      tr.insertCell().appendChild(quantityInput);
      const actions = tr.insertCell();
      ['approve', 'decline'].forEach((decision) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'applied-secondary';
        button.textContent = decision === 'approve' ? 'Approve & add' : 'Decline';
        button.addEventListener('click', () =>
          reviewPrintRequest(request[0], decision, rateInput, quantityInput, button)
        );
        actions.appendChild(button);
      });
    });
  }

  function render(response) {
    [books, orders, balances, ledger].forEach((body) => body.replaceChildren());
    if (printRequests) renderPrintRequests(response.printRequests || []);
    if (!response.books.length) empty(books, 6);
    response.books.forEach((book) => {
      const tr = row(books, [book[0], book[1], book[2], book[4], book[5]]);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'applied-secondary';
      button.textContent = 'Edit';
      button.addEventListener('click', () => {
        ['bookId', 'name', 'author', 'description', 'rate', 'quantity', 'image', 'pdf'].forEach((field, index) => {
          bookForm.elements[field].value = book[index] || '';
        });
        bookForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      tr.insertCell().appendChild(button);
    });
    if (!response.orders.length) empty(orders, prefix === 'book-rally' ? 12 : prefix === 'publications' ? 14 : 10);
    response.orders.slice().reverse().forEach((order) => {
      const values = prefix === 'publications'
        ? [order[0], order[1], order[3], `${order[5]} (${order[4]})`, order[6], order[9], order[10],
          order[13], order[14], order[16], order[17], order[12], order[18]]
        : [order[0], order[1], order[3], `${order[5]} (${order[4]})`, order[6], order[9], order[10], order[12], order[18]];
      if (prefix === 'book-rally') values.splice(8, 0, order[13], order[17]);
      const tr = row(orders, values);
      const cell = tr.insertCell();
      const canStart = prefix === 'book-rally'
        ? !order[14] || order[17] === 'VERIFIED / PAID'
        : prefix !== 'publications' || order[17] === 'VERIFIED / PAID';
      const actions = order[18] === 'SUBMITTED' ? (canStart ? ['IN PROGRESS', 'CANCELLED'] : ['CANCELLED']) :
        order[18] === 'IN PROGRESS' ? ['FULFILLED', 'CANCELLED'] : [];
      if (!actions.length) cell.textContent = '—';
      actions.forEach((next) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'applied-secondary';
        button.textContent = next === 'IN PROGRESS' ? 'Start' : next === 'FULFILLED' ? 'Fulfil' : 'Cancel';
        button.addEventListener('click', () => updateOrder(order[0], next, button));
        cell.appendChild(button);
      });
    });
    const totals = new Map();
    if (!response.ledger.length) empty(ledger, 6);
    response.ledger.slice().reverse().forEach((entry) => {
      const type = entry[3];
      if (!['customer-sale', 'customer-payment', 'supplier-charge', 'supplier-payment'].includes(type)) {
        throw new Error(`The ${label} ledger contains an unknown entry type.`);
      }
      const amount = String(entry[6]).trim();
      if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) throw new Error(`The ${label} ledger contains an invalid amount.`);
      const group = type.startsWith('customer-') ? 'Customer' : prefix === 'book-rally' ? 'Publisher' : 'Supplier';
      const key = `${group}:${String(entry[4]).trim().toLowerCase()}`;
      const existing = totals.get(key) || { group, party: entry[4], paise: 0 };
      existing.paise += Math.round(Number(amount) * 100) * (type.endsWith('-payment') ? -1 : 1);
      totals.set(key, existing);
      row(ledger, [entry[2], type, entry[4], entry[5], amount, entry[7]]);
    });
    if (!totals.size) empty(balances, 3);
    totals.forEach((total) => row(balances, [total.group, total.party, (total.paise / 100).toFixed(2)]));
  }

  async function load() {
    if (!token) return false;
    const currentToken = token;
    message(`Loading ${label} records...`);
    try {
      const response = await window.PACNativeForms.request(`${actionPrefix}Records`, { token: currentToken });
      if (token !== currentToken) return false;
      render(response);
      message('Records loaded.');
      return true;
    } catch (error) {
      if (token === currentToken) message(error.message, true);
      return false;
    }
  }

  async function save(form, action) {
    if (!token || !form.reportValidity()) return;
    const currentToken = token;
    const button = form.querySelector('button[type="submit"]');
    const payload = Object.fromEntries(new FormData(form).entries());
    if (form === ledgerForm) {
      if (!submissionId) submissionId = newSubmissionId();
      payload.submissionId = submissionId;
    }
    button.disabled = true;
    message('Saving...');
    try {
      const result = await window.PACNativeForms.request(action, { ...payload, token: currentToken });
      if (token !== currentToken) return;
      form.reset();
      if (form === ledgerForm) submissionId = '';
      const successMessage = prefix === 'book-rally' && form === bookForm
        ? `Book saved. Book ID: ${result.bookId}.`
        : 'Saved.';
      if (await load()) message(successMessage);
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  bookForm.addEventListener('submit', (event) => { event.preventDefault(); save(bookForm, `${actionPrefix}SaveBook`); });
  ledgerForm.addEventListener('submit', (event) => { event.preventDefault(); save(ledgerForm, `${actionPrefix}RecordEntry`); });
  document.getElementById(`${prefix}-reload`).addEventListener('click', load);
  document.addEventListener('prayas:secure-admin-session', (event) => {
    const session = event.detail;
    const allowed = session && session.token && session.user &&
      (session.user.role === 'superadmin' || (session.user.role === role && session.user.school === prefix));
    token = allowed ? session.token : '';
    section.hidden = !allowed;
    nav.hidden = !allowed;
    [books, orders, balances, ledger].forEach((body) => body.replaceChildren());
    if (printRequests) printRequests.replaceChildren();
    bookForm.reset();
    ledgerForm.reset();
    submissionId = '';
    if (allowed) load();
    else status.textContent = '';
  });
  }
  initTradingAdmin('book-rally', 'bookRally', 'book-rally-admin', 'Book Rally');
  initTradingAdmin('publications', 'publications', 'publications-admin', 'Publications');
  initTradingAdmin('amar-pathar', 'amarPathar', 'amar-pathar-admin', 'Amar Pathar');
})();
