(function () {
  const section = document.getElementById('chitrakala-admin-section');
  if (!section) return;
  const nav = document.getElementById('chitrakala-admin-nav');
  const status = document.getElementById('chitrakala-admin-status');
  const applications = document.getElementById('chitrakala-admin-applications');
  const payments = document.getElementById('chitrakala-admin-payments');
  const students = document.getElementById('chitrakala-admin-students');
  let token = '';

  function message(text, error) {
    status.textContent = text;
    status.className = `applied-status${error ? ' is-error' : ''}`;
  }

  function rowWithCells(body, values) {
    const row = body.insertRow();
    values.forEach((value) => { row.insertCell().textContent = value || '—'; });
    return row;
  }

  async function review(kind, id, decision, button) {
    if (!window.confirm(decision === 'approve'
      ? 'Confirm that the cash has been received and approve this record?'
      : 'Decline this cash request?')) return;
    const currentToken = token;
    button.disabled = true;
    message('Saving review...');
    try {
      const result = await window.PACNativeForms.request('chitrakalaReview', { token: currentToken, kind, id, decision });
      if (token !== currentToken) return;
      await load();
      message(result.rollNumber ? `Approved. Class ${result.className}, roll ${result.rollNumber}.` : 'Review saved.');
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  }

  function addActions(row, kind, id, state) {
    const cell = row.insertCell();
    if (state !== 'PENDING CASH') {
      cell.textContent = 'Reviewed';
      return;
    }
    ['approve', 'decline'].forEach((decision) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'applied-secondary';
      button.textContent = decision === 'approve' ? 'Approve' : 'Decline';
      button.addEventListener('click', () => review(kind, id, decision, button));
      cell.appendChild(button);
    });
  }

  function render(body, records, columnCount, renderRow) {
    body.replaceChildren();
    if (!records.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = columnCount;
      cell.textContent = 'No records.';
      return;
    }
    records.slice().reverse().forEach(renderRow);
  }

  async function load() {
    if (!token) return;
    const currentToken = token;
    message('Loading Chitrakala records...');
    try {
      const response = await window.PACNativeForms.request('chitrakalaAdminRecords', { token: currentToken });
      if (token !== currentToken) return;
      render(applications, response.applications, 8, (record) => {
        const row = rowWithCells(applications, [record[0], record[2], record[3], record[4], record[5], record[6], record[7]]);
        addActions(row, 'admission', record[0], record[7]);
      });
      render(payments, response.payments, 8, (record) => {
        const row = rowWithCells(payments, [record[0], record[3], record[4], record[5], record[6], record[7], record[9]]);
        addActions(row, 'payment', record[0], record[9]);
      });
      render(students, response.students, 6, (record) => rowWithCells(students, record.slice(0, 6)));
      message('Records loaded.');
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    }
  }

  document.getElementById('chitrakala-admin-reload').addEventListener('click', load);
  document.addEventListener('prayas:secure-admin-session', (event) => {
    const session = event.detail;
    const allowed = session && session.token && session.user &&
      ['superadmin', 'chitrakala-admin'].includes(session.user.role);
    token = allowed ? session.token : '';
    section.hidden = !allowed;
    nav.hidden = !allowed;
    applications.replaceChildren();
    payments.replaceChildren();
    students.replaceChildren();
    if (allowed) load();
    else status.textContent = '';
  });
})();
