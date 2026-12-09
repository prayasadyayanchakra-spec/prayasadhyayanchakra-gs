(function () {
  const section = document.getElementById('applied-students-section');
  if (!section) return;

  const status = document.getElementById('admissions-status');
  const bootstrapForm = document.getElementById('admissions-bootstrap-form');
  const loginForm = document.getElementById('admissions-login-form');
  const tools = document.getElementById('applied-students-tools');
  const filterForm = document.getElementById('applied-students-filters');
  const schoolAdminForm = document.getElementById('school-admin-form');
  const results = document.getElementById('applied-students-results');
  const count = document.getElementById('applied-students-count');
  const logoutButtons = document.querySelectorAll('#admissions-logout, #adminNavLogout');
  const navLogoutButton = document.getElementById('adminNavLogout');
  const detailDialog = document.getElementById('application-detail-dialog');
  const detailBody = document.getElementById('application-detail-body');
  const historyPanel = document.getElementById('application-history');
  const actionsPanel = document.getElementById('application-actions');
  const feeSection = document.getElementById('fee-payments-section');
  const feeFilterForm = document.getElementById('fee-payments-filters');
  const feeResults = document.getElementById('fee-payments-results');
  const feeStatus = document.getElementById('fee-payments-status');
  const feeCount = document.getElementById('fee-payments-count');
  const feeHistory = document.getElementById('fee-payment-history');
  document.querySelectorAll('#adminLoginLink, #adminSidebarLoginLink').forEach((link) => {
    link.addEventListener('click', () => {
      if (link.id === 'adminLoginLink' && user && navLogoutButton) {
        navLogoutButton.hidden = !navLogoutButton.hidden;
        return;
      }
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  document.querySelectorAll('[data-admin-protected-target]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = document.querySelector(link.getAttribute('href'));
      if (target && target.hidden) {
        event.preventDefault();
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setStatus(user ? 'This section is not available to your account.' : 'Sign in to access this section.', user ? 'error' : undefined);
      }
    });
  });
  let token = '';
  let user = null;
  let applications = [];
  let feePayments = [];
  let currentApplication = null;

  function setStatus(message, type) {
    status.textContent = message;
    status.className = `applied-status${type ? ` is-${type}` : ''}`;
  }

  function setBusy(form, busy) {
    form.querySelectorAll('button[type="submit"]').forEach((button) => { button.disabled = busy; });
  }

  async function send(action, payload) {
    return window.PACNativeForms.request(action, payload);
  }

  function matchingStatus(record) {
    return record['Payment Method'] === 'Cash' ? 'NOT APPLICABLE' : record['Transaction Matching Status'];
  }

  function renderApplications(records) {
    applications = records;
    results.replaceChildren();
    count.textContent = `${records.length}${records.length === 1000 ? '+' : ''} application${records.length === 1 ? '' : 's'}`;
    if (!records.length) {
      const row = results.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 10;
      cell.textContent = 'No applications match these filters.';
      return;
    }

    records.forEach((application, index) => {
      const row = results.insertRow();
      [
        application['Application ID'], application['Application Date'], application['School Name'],
        application['Student Full Name'], application['Admission Class'], application['Admission Fee'],
        application['Payment Status'], matchingStatus(application), application['Application Status']
      ].forEach((value) => { row.insertCell().textContent = value || '—'; });
      const actionCell = row.insertCell();
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'applied-view-button';
      button.textContent = 'View';
      button.addEventListener('click', () => openApplication(index));
      actionCell.appendChild(button);
    });
  }

  async function loadApplications() {
    if (!token) return;
    const formData = new FormData(filterForm);
    const filters = Object.fromEntries(formData.entries());
    if (user && user.role !== 'superadmin') filters.school = '';
    setStatus('Loading application records…');
    try {
      const response = await send('listApplications', { ...filters, token });
      renderApplications(response.applications || []);
      setStatus(response.truncated
        ? 'Showing the newest 1,000 applications. Narrow the filters to find older records.'
        : `Signed in as ${user.displayName || user.username}${user.school ? ` · ${user.school}` : ''}.`, 'success');
    } catch (error) {
      if (error.message.includes('session expired') || error.message.includes('Sign in')) signOut(false);
      setStatus(error.message, 'error');
    }
  }

  function createDetailList(application) {
    detailBody.replaceChildren();
    const list = document.createElement('dl');
    list.className = 'application-detail-list';
    Object.entries(application).forEach(([label, value]) => {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = label;
      const definition = document.createElement('dd');
      definition.textContent = (label === 'Transaction Matching Status' ? matchingStatus(application) : value) || '—';
      item.append(term, definition);
      list.appendChild(item);
    });
    detailBody.appendChild(list);
  }

  function actionButton(label, updateType, value) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'applied-secondary';
    button.textContent = label;
    button.addEventListener('click', () => updateApplication(updateType, value));
    actionsPanel.appendChild(button);
  }

  function renderActions(application) {
    actionsPanel.replaceChildren();
    if (application['Payment Status'] === 'PENDING VERIFICATION' && application['Transaction Matching Status'] === 'MATCHED') {
      actionButton('Verify matched transaction', 'verify-payment');
    }
    if (application['Payment Status'] === 'CASH – PENDING COLLECTION') actionButton('Mark cash collected', 'mark-cash-collected');
    if (application['Payment Status'] === 'VERIFIED / PAID' && application['Application Status'] !== 'APPROVED') {
      actionButton('Approve student', 'approve-admission');
    }
    if (!['APPROVED', 'REJECTED'].includes(application['Application Status'])) {
      actionButton('Reject application', 'reject-admission');
    }
    if (!['REJECTED', 'REFUNDED', 'VERIFIED / PAID'].includes(application['Payment Status'])) {
      actionButton('Reject payment', 'set-payment-status', 'REJECTED');
    }
    if (user && user.role === 'superadmin' && application['Payment Status'] === 'VERIFIED / PAID') {
      actionButton('Mark refunded', 'set-payment-status', 'REFUNDED');
    }
    if (!['APPROVED', 'REJECTED'].includes(application['Application Status'])) {
      const appStatus = document.createElement('select');
      ['SUBMITTED', 'UNDER REVIEW'].forEach((value) => {
        const option = new Option(value, value);
        option.selected = value === application['Application Status'];
        appStatus.add(option);
      });
      const saveStatus = document.createElement('button');
      saveStatus.type = 'button';
      saveStatus.className = 'applied-primary';
      saveStatus.textContent = 'Update application status';
      saveStatus.addEventListener('click', () => updateApplication('set-application-status', appStatus.value));
      actionsPanel.append(appStatus, saveStatus);
    }
  }

  async function openApplication(index) {
    currentApplication = applications[index];
    if (!currentApplication) return;
    createDetailList(currentApplication);
    renderActions(currentApplication);
    historyPanel.replaceChildren();
    const heading = document.createElement('h4');
    heading.textContent = 'Payment and application history';
    const list = document.createElement('ul');
    list.className = 'application-history';
    historyPanel.append(heading, list);
    detailDialog.showModal();
    try {
      const response = await send('applicationHistory', { token, applicationId: currentApplication['Application ID'] });
      if (!response.history.length) {
        const item = document.createElement('li');
        item.textContent = 'No history recorded.';
        list.appendChild(item);
      } else {
        response.history.forEach((entry) => {
          const item = document.createElement('li');
          item.textContent = `${entry.timestamp} · ${entry.adminUser} · ${entry.action}${entry.field ? ` · ${entry.field}: ${entry.previousValue || '—'} → ${entry.newValue || '—'}` : ''}`;
          list.appendChild(item);
        });
      }
    } catch (error) {
      const item = document.createElement('li');
      item.textContent = `History unavailable: ${error.message}`;
      list.appendChild(item);
    }
  }

  async function updateApplication(updateType, value) {
    if (!currentApplication) return;
    try {
      const response = await send('updateApplication', {
        token,
        applicationId: currentApplication['Application ID'],
        updateType,
        value: value || ''
      });
      await loadApplications();
      setStatus(updateType === 'approve-admission'
        ? `Student approved. Student ID ${response.studentId}; roll number ${response.rollNumber}.`
        : 'Application updated and audit history recorded.', 'success');
      const selected = applications.find((record) => record['Application ID'] === currentApplication['Application ID']);
      if (selected) {
        currentApplication = selected;
        createDetailList(selected);
        renderActions(selected);
        detailDialog.close();
        await openApplication(applications.indexOf(selected));
      }
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  function exportWorkbook(records, fileName, sheetName, setError) {
    if (!records.length) {
      setError('There are no records to export.');
      return;
    }
    if (!window.XLSX) {
      setError('Excel export is unavailable because the spreadsheet library did not load.');
      return;
    }
    const workbook = window.XLSX.utils.book_new();
    const worksheet = window.XLSX.utils.json_to_sheet(records);
    window.XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    window.XLSX.writeFile(workbook, fileName);
  }

  function exportApplications() {
    exportWorkbook(applications, 'applied-students.xlsx', 'Applications', (message) => setStatus(message, 'error'));
  }

  function showAuthenticated(response) {
    if (!response || !response.token || !response.user || !response.user.username || !response.user.role) {
      throw new Error('The server returned an invalid admin session.');
    }
    token = response.token;
    user = response.user;
    let sessionSaved = true;
    try {
      window.PACNativeForms.saveAdminSessionToken(token);
    } catch (error) {
      sessionSaved = false;
      console.error('Could not retain the admin session in this tab:', error);
    }
    document.getElementById('admissions-auth').hidden = true;
    const schoolAccess = user.role === 'superadmin' || user.role === 'school-admin';
    tools.hidden = !schoolAccess;
    document.getElementById('admissions-logout').hidden = false;
    if (navLogoutButton) navLogoutButton.hidden = true;
    schoolAdminForm.hidden = user.role !== 'superadmin';
    if (user.role !== 'superadmin') filterForm.elements.school.disabled = true;
    if (user.role !== 'superadmin') feeFilterForm.elements.school.disabled = true;
    feeSection.hidden = !schoolAccess;
    document.querySelectorAll('[data-secure-admin-link]').forEach((link) => { link.hidden = !schoolAccess; });
    document.dispatchEvent(new CustomEvent('prayas:secure-admin-session', { detail: { token: token, user: user } }));
    if (schoolAccess) {
      loadApplications();
      loadFeePayments();
    }
    return sessionSaved;
  }

  function signOut(announce) {
    const currentToken = token;
    let sessionCleared = true;
    try {
      window.PACNativeForms.clearAdminSessionToken();
    } catch (error) {
      sessionCleared = false;
      console.error('Could not clear the admin session from this tab:', error);
    }
    token = '';
    user = null;
    applications = [];
    feePayments = [];
    tools.hidden = true;
    feeSection.hidden = true;
    document.querySelectorAll('[data-secure-admin-link]').forEach((link) => { link.hidden = true; });
    document.dispatchEvent(new CustomEvent('prayas:secure-admin-session', { detail: null }));
    document.getElementById('admissions-auth').hidden = false;
    bootstrapForm.hidden = true;
    loginForm.hidden = false;
    logoutButtons.forEach((button) => { button.hidden = true; });
    filterForm.elements.school.disabled = false;
    feeFilterForm.elements.school.disabled = false;
    results.replaceChildren();
    count.textContent = '0 applications';
    feeCount.textContent = '0 payments';
    feeResults.replaceChildren();
    feeHistory.replaceChildren();
    if (currentToken) send('adminLogout', { token: currentToken }).catch((error) => console.error('Admin sign out failed:', error));
    if (!sessionCleared) setStatus('Signed out, but this tab could not clear its saved session.', 'error');
    else if (announce) setStatus('Signed out of Applied Students.', 'success');
  }

  function setFeeStatus(message, type) {
    feeStatus.textContent = message;
    feeStatus.className = `applied-status${type ? ` is-${type}` : ''}`;
  }

  async function loadFeePayments() {
    if (!token) return;
    const filters = Object.fromEntries(new FormData(feeFilterForm).entries());
    if (user && user.role !== 'superadmin') filters.school = user.school;
    setFeeStatus('Loading fee payment records…');
    try {
      const response = await send('listFeePayments', { ...filters, token });
      feePayments = response.payments || [];
      renderFeePayments(feePayments);
      setFeeStatus(response.truncated
        ? 'Showing the newest 1,000 fee payments. Narrow the filters to find older records.'
        : `Signed in as ${user.displayName || user.username}${user.school ? ` · ${user.school}` : ''}.`, 'success');
    } catch (error) {
      if (error.message.includes('session expired') || error.message.includes('Sign in')) signOut(false);
      setFeeStatus(error.message, 'error');
    }
  }

  function renderFeePayments(records) {
    feeResults.replaceChildren();
    feeCount.textContent = `${records.length}${records.length === 1000 ? '+' : ''} payment${records.length === 1 ? '' : 's'}`;
    if (!records.length) {
      const row = feeResults.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 10;
      cell.textContent = 'No fee payments match these filters.';
      return;
    }
    records.forEach((payment) => {
      const row = feeResults.insertRow();
      [
        payment['Payment ID'], payment['Student Name'], payment['School Name'],
        payment.Class, payment['Fee Period'], payment.Amount,
        `${payment['Payment Method'] || '—'}${payment['UTR Reference Number'] ? ` · ${payment['UTR Reference Number']}` : ''}`,
        payment['Payment Status'], matchingStatus(payment)
      ].forEach((value) => { row.insertCell().textContent = value || '—'; });
      const actionCell = row.insertCell();
      if (payment['Payment Status'] !== 'VERIFIED / PAID' && payment['Payment Status'] !== 'REJECTED') {
        const approve = document.createElement('button');
        approve.type = 'button';
        approve.className = 'applied-primary';
        approve.textContent = payment['Payment Method'] === 'Cash' ? 'Confirm cash & approve' : 'Approve payment';
        approve.disabled = payment['Payment Method'] !== 'Cash' && payment['Transaction Matching Status'] !== 'MATCHED';
        approve.addEventListener('click', () => updateFeePayment(payment, 'approve-fee-payment'));
        actionCell.appendChild(approve);
        const reject = document.createElement('button');
        reject.type = 'button';
        reject.className = 'applied-secondary';
        reject.textContent = 'Reject';
        reject.addEventListener('click', () => updateFeePayment(payment, 'reject-fee-payment'));
        actionCell.appendChild(reject);
      }
      const history = document.createElement('button');
      history.type = 'button';
      history.className = 'applied-secondary';
      history.textContent = 'History';
      history.addEventListener('click', () => loadFeePaymentHistory(payment['Payment ID']));
      actionCell.appendChild(history);
    });
  }

  async function updateFeePayment(payment, updateType) {
    try {
      const response = await send('updateFeePayment', { token, paymentId: payment['Payment ID'], updateType });
      await loadFeePayments();
      setFeeStatus(response.receiptId
        ? `Payment approved. Receipt ${response.receiptId}.`
        : `Payment status updated: ${response.paymentStatus || 'complete'}.`, 'success');
    } catch (error) {
      setFeeStatus(error.message, 'error');
    }
  }

  async function loadFeePaymentHistory(paymentId) {
    feeHistory.replaceChildren();
    const heading = document.createElement('h3');
    heading.textContent = `Payment history · ${paymentId}`;
    feeHistory.appendChild(heading);
    try {
      const response = await send('feePaymentHistory', { token, paymentId });
      const list = document.createElement('ul');
      list.className = 'application-history';
      (response.history || []).forEach((entry) => {
        const item = document.createElement('li');
        item.textContent = `${entry.timestamp} · ${entry.adminUser} · ${entry.action}${entry.field ? ` · ${entry.field}: ${entry.previousValue || '—'} → ${entry.newValue || '—'}` : ''}`;
        list.appendChild(item);
      });
      if (!response.history || !response.history.length) {
        const item = document.createElement('li');
        item.textContent = 'No payment history recorded.';
        list.appendChild(item);
      }
      feeHistory.appendChild(list);
    } catch (error) {
      setFeeStatus(error.message, 'error');
    }
  }

  function exportFeePayments() {
    exportWorkbook(feePayments, 'fee-payments.xlsx', 'Fee Payments', (message) => setFeeStatus(message, 'error'));
  }

  async function initializeAccess() {
    try {
      const state = await send('adminState', {});
      if (state.needsBootstrap) {
        if (state.bootstrapConfigured) {
          bootstrapForm.hidden = false;
          loginForm.hidden = true;
          setStatus('Create the initial Super Admin using the one-time setup token.');
        } else {
          setStatus('Initial setup is not configured. Set the one-time bootstrap token in Apps Script properties.', 'error');
        }
      } else {
        bootstrapForm.hidden = true;
        loginForm.hidden = false;
        setStatus('Sign in with an admissions admin account.');
      }
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  async function restoreAccess() {
    let savedToken;
    try {
      savedToken = window.PACNativeForms.getAdminSessionToken();
      if (savedToken) {
        const response = await send('adminSession', { token: savedToken });
        if (!showAuthenticated({ token: savedToken, user: response.user })) {
          setStatus('Signed in, but this browser cannot retain the session across pages.', 'error');
        }
        return;
      }
    } catch (error) {
      console.error('Could not restore the secure admin session:', error);
      document.getElementById('admissions-auth').hidden = false;
      if (savedToken && error.message.includes('session expired')) {
        try {
          window.PACNativeForms.clearAdminSessionToken();
        } catch (storageError) {
          console.error('Could not clear the expired admin session:', storageError);
        }
      }
      await initializeAccess();
      setStatus(`Could not restore the admin session: ${error.message}`, 'error');
      return;
    }
    await initializeAccess();
  }

  bootstrapForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!bootstrapForm.reportValidity()) return;
    setBusy(bootstrapForm, true);
    const payload = Object.fromEntries(new FormData(bootstrapForm).entries());
    try {
      const response = await send('adminBootstrap', payload);
      bootstrapForm.reset();
      const sessionSaved = showAuthenticated(response);
      setStatus(sessionSaved ? 'Super Admin account created securely.' : 'Account created, but this browser cannot retain the session across pages.', sessionSaved ? 'success' : 'error');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      setBusy(bootstrapForm, false);
    }
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;
    setBusy(loginForm, true);
    try {
      const response = await send('adminLogin', Object.fromEntries(new FormData(loginForm).entries()));
      loginForm.reset();
      const sessionSaved = showAuthenticated(response);
      setStatus(sessionSaved ? `Signed in as ${user.displayName || user.username}.` : 'Signed in, but this browser cannot retain the session across pages.', sessionSaved ? 'success' : 'error');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      setBusy(loginForm, false);
    }
  });

  schoolAdminForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!schoolAdminForm.reportValidity()) return;
    setBusy(schoolAdminForm, true);
    try {
      const response = await send('createSchoolAdmin', { ...Object.fromEntries(new FormData(schoolAdminForm).entries()), token });
      schoolAdminForm.reset();
      setStatus(`School admin ${response.username} created. Share the temporary password securely.`, 'success');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      setBusy(schoolAdminForm, false);
    }
  });

  filterForm.addEventListener('submit', (event) => { event.preventDefault(); loadApplications(); });
  feeFilterForm.addEventListener('submit', (event) => { event.preventDefault(); loadFeePayments(); });
  document.getElementById('fee-payments-reload').addEventListener('click', loadFeePayments);
  document.getElementById('fee-payments-export').addEventListener('click', exportFeePayments);
  document.getElementById('applied-students-clear').addEventListener('click', () => { filterForm.reset(); loadApplications(); });
  document.getElementById('applied-students-export').addEventListener('click', exportApplications);
  logoutButtons.forEach((button) => button.addEventListener('click', () => signOut(true)));
  document.getElementById('application-detail-close').addEventListener('click', () => detailDialog.close());
  detailDialog.addEventListener('click', (event) => {
    if (event.target === detailDialog) detailDialog.close();
  });

  restoreAccess();
})();
