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
  const studentRegisterFilters = document.getElementById('student-register-filters');
  const studentRegisterResults = document.getElementById('student-register-results');
  const studentRegisterStatus = document.getElementById('student-register-status');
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
  let students = [];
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

  function matchesColumnFilters(group, values) {
    return Array.from(document.querySelectorAll(`[data-column-filter="${group}"]`)).every((input) => {
      const filter = input.value.trim().toLowerCase();
      return !filter || String(values[input.dataset.filterKey] || '').toLowerCase().includes(filter);
    });
  }

  function renderStudentRegister(records) {
    studentRegisterResults.replaceChildren();
    if (!records.length) {
      const row = studentRegisterResults.insertRow();
      const cell = row.insertCell();
      cell.colSpan = user && user.role === 'superadmin' ? 10 : 7;
      cell.textContent = 'No student records found for this filter.';
      return;
    }
    records.forEach((student) => {
      const row = studentRegisterResults.insertRow();
      [
        ...(user && user.role === 'superadmin' ? [student.schoolName] : []),
        student.studentId, student.name
      ].forEach((value) => {
        row.insertCell().textContent = value || '—';
      });
      const classCell = row.insertCell();
      const classInput = document.createElement('input');
      classInput.value = student.className || '';
      classInput.required = true;
      classInput.maxLength = 80;
      classInput.setAttribute('aria-label', `Class for ${student.name || 'student'}`);
      classInput.placeholder = 'Class';
      classInput.className = 'student-register-class-input';
      classCell.appendChild(classInput);
      const sectionCell = row.insertCell();
      const sectionInput = document.createElement('input');
      sectionInput.value = student.section || '';
      sectionInput.required = true;
      sectionInput.maxLength = 40;
      sectionInput.setAttribute('aria-label', `Section for ${student.name || 'student'}`);
      sectionInput.placeholder = 'A, B, C…';
      sectionCell.appendChild(sectionInput);
      const rollCell = row.insertCell();
      const rollInput = document.createElement('input');
      rollInput.value = student.rollNumber || '';
      rollInput.required = true;
      rollInput.maxLength = 32;
      rollInput.setAttribute('aria-label', `Roll number for ${student.name || 'student'}`);
      rollInput.placeholder = 'Enter roll number';
      rollCell.appendChild(rollInput);
      const specialCell = row.insertCell();
      if (student.isPrayasStudent) {
        const badge = document.createElement('span');
        badge.className = 'prayas-student-badge';
        badge.innerHTML = '<span class="prayas-student-dot" aria-hidden="true"></span>Prayas Student';
        specialCell.appendChild(badge);
      } else {
        specialCell.textContent = '—';
      }
      const isSuperAdmin = user && user.role === 'superadmin';
      const monthlyExemptionCell = row.insertCell();
      monthlyExemptionCell.hidden = !isSuperAdmin;
      const monthlyExemption = document.createElement('input');
      monthlyExemption.type = 'checkbox';
      monthlyExemption.checked = Boolean(student.monthlyFeeExempt);
      monthlyExemption.disabled = !student.studentId || student.source !== 'verified';
      monthlyExemption.setAttribute('aria-label', `Exempt ${student.name || 'student'} from monthly fees`);
      monthlyExemptionCell.appendChild(monthlyExemption);
      const admissionExemptionCell = row.insertCell();
      admissionExemptionCell.hidden = !isSuperAdmin;
      const admissionExemption = document.createElement('input');
      admissionExemption.type = 'checkbox';
      admissionExemption.checked = Boolean(student.admissionFeeExempt);
      admissionExemption.disabled = !student.studentId || student.source !== 'verified';
      admissionExemption.setAttribute('aria-label', `Exempt ${student.name || 'student'} from admission fees`);
      admissionExemptionCell.appendChild(admissionExemption);
      const actionCell = row.insertCell();
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'applied-primary';
      save.textContent = 'Save';
      save.addEventListener('click', async () => {
        if (!classInput.value.trim() || !sectionInput.value.trim() || !rollInput.value.trim()) {
          if (!classInput.value.trim()) classInput.reportValidity();
          else if (!sectionInput.value.trim()) sectionInput.reportValidity();
          else rollInput.reportValidity();
          return;
        }
        const classChanged = classInput.value.trim().toLowerCase() !== String(student.className || '').trim().toLowerCase();
        const now = new Date();
        const classUpdateOpen = now.getMonth() > 2 || (now.getMonth() === 2 && now.getDate() >= 25);
        if (classChanged && !classUpdateOpen) {
          studentRegisterStatus.textContent = 'Class changes for the new academic year open on March 25. Section and roll number updates remain available.';
          studentRegisterStatus.className = 'applied-status is-error';
          return;
        }
        save.disabled = true;
        studentRegisterStatus.textContent = `Saving assignment for ${student.name}…`;
        try {
          const assignmentResult = await send('updateStudentAssignment', {
            token, studentKey: student.studentKey, school: student.schoolKey,
            className: classInput.value.trim(), section: sectionInput.value.trim(), rollNumber: rollInput.value.trim()
          });
          await loadStudentRegister();
          if (classChanged && assignmentResult.className !== classInput.value.trim()) {
            studentRegisterStatus.textContent = 'The school admin service must be redeployed before class changes can be saved. Section and roll number updates were saved.';
            studentRegisterStatus.className = 'applied-status is-error';
            return;
          }
          studentRegisterStatus.textContent = `Saved class ${classInput.value.trim()}, section ${sectionInput.value.trim()}, and roll ${rollInput.value.trim()} for ${student.name}.`;
          studentRegisterStatus.className = 'applied-status is-success';
        } catch (error) {
          studentRegisterStatus.textContent = error.message;
          studentRegisterStatus.className = 'applied-status is-error';
          save.disabled = false;
        }
      });
      actionCell.appendChild(save);
      if (isSuperAdmin) {
        const saveExemptions = document.createElement('button');
        saveExemptions.type = 'button';
        saveExemptions.className = 'applied-secondary';
        saveExemptions.textContent = 'Save exemptions';
        saveExemptions.disabled = !student.studentId || student.source !== 'verified';
        saveExemptions.title = saveExemptions.disabled ? 'A verified student profile is required to manage exemptions.' : '';
        saveExemptions.addEventListener('click', async () => {
          saveExemptions.disabled = true;
          studentRegisterStatus.textContent = `Saving fee exemptions for ${student.name}…`;
          try {
            await send('updateStudentFeeExemptions', {
              token, studentId: student.studentId, school: student.schoolKey,
              monthlyFeeExempt: monthlyExemption.checked,
              admissionFeeExempt: admissionExemption.checked
            });
            await loadStudentRegister();
            studentRegisterStatus.textContent = `Fee exemptions saved for ${student.name}.`;
            studentRegisterStatus.className = 'applied-status is-success';
          } catch (error) {
            studentRegisterStatus.textContent = error.message;
            studentRegisterStatus.className = 'applied-status is-error';
            saveExemptions.disabled = false;
          }
        });
        actionCell.appendChild(saveExemptions);
      }
    });
  }

  function filterStudentRegister() {
    const filters = Object.fromEntries(new FormData(studentRegisterFilters).entries());
    const query = String(filters.search || '').trim().toLowerCase();
    const school = String(filters.school || '').trim().toLowerCase();
    const columnFilters = Object.fromEntries(Array.from(document.querySelectorAll('.student-register-column-filter')).map((input) => [
      input.dataset.filterColumn, input.value.trim().toLowerCase()
    ]));
    const matched = students.filter((student) => (!school || student.schoolKey === school) && (!query ||
      [student.studentId, student.name, student.fatherName, student.className, student.section, student.rollNumber]
        .join(' ').toLowerCase().includes(query)) && Object.entries(columnFilters).every(([key, value]) =>
          !value || String(student[key] || '').toLowerCase().includes(value)));
    renderStudentRegister(matched);
  }

  async function loadStudentRegister() {
    if (!token || !studentRegisterResults) return;
    const school = studentRegisterFilters.elements.school;
    if (user.role !== 'superadmin') {
      school.value = user.school;
      school.disabled = true;
    }
    studentRegisterStatus.textContent = 'Loading student register…';
    studentRegisterStatus.className = 'applied-status';
    try {
      const response = await send('listStudents', { token, school: user.role === 'superadmin' ? school.value : user.school });
      students = response.students || [];
      filterStudentRegister();
      studentRegisterStatus.textContent = `Loaded ${students.length} students.${response.warnings && response.warnings.length ? ` Some published rosters could not be loaded: ${response.warnings.join(' · ')}` : ''}`;
      studentRegisterStatus.className = response.warnings && response.warnings.length ? 'applied-status' : 'applied-status is-success';
    } catch (error) {
      studentRegisterStatus.textContent = error.message;
      studentRegisterStatus.className = 'applied-status is-error';
    }
  }

  function renderApplications(records) {
    applications = records;
    const visibleRecords = records.filter((application) => matchesColumnFilters('application', {
      id: application['Application ID'], date: application['Application Date'], student: application['Student Full Name'],
      className: application['Admission Class'], section: application.Section, fee: application['Admission Fee'],
      payment: application['Payment Status'], match: matchingStatus(application), status: application['Application Status']
    }));
    results.replaceChildren();
    count.textContent = `${visibleRecords.length}${visibleRecords.length === 1000 ? '+' : ''} application${visibleRecords.length === 1 ? '' : 's'}`;
    if (!visibleRecords.length) {
      const row = results.insertRow();
      const cell = row.insertCell();
      cell.colSpan = user && user.role === 'superadmin' ? 11 : 10;
      cell.textContent = 'No applications match these filters.';
      return;
    }

    visibleRecords.forEach((application) => {
      const row = results.insertRow();
      [
        application['Application ID'], application['Application Date'],
        ...(user && user.role === 'superadmin' ? [application['School Name']] : []),
        application['Student Full Name'], application['Admission Class'], application.Section, application['Admission Fee'],
        application['Payment Status'], matchingStatus(application), application['Application Status']
      ].forEach((value) => { row.insertCell().textContent = value || '—'; });
      const actionCell = row.insertCell();
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'applied-view-button';
      button.setAttribute('aria-label', 'View application details');
      button.title = 'View application details';
      const eye = document.createElement('i');
      eye.className = 'fas fa-eye';
      eye.setAttribute('aria-hidden', 'true');
      button.appendChild(eye);
      button.addEventListener('click', () => openApplication(application));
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
      if (user.role !== 'superadmin') setStatus(`Signed in as ${user.displayName || user.username}.`, 'success');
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
      if (label === 'School Name' && user && user.role !== 'superadmin') return;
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
    if (['VERIFIED / PAID', 'EXEMPTED'].includes(application['Payment Status']) && application['Application Status'] !== 'APPROVED') {
      const assignmentForm = document.createElement('form');
      assignmentForm.className = 'student-assignment-form';
      const sectionLabel = document.createElement('label');
      sectionLabel.textContent = 'Section';
      const sectionInput = document.createElement('input');
      sectionInput.name = 'section';
      sectionInput.required = true;
      sectionInput.maxLength = 40;
      sectionInput.placeholder = 'A, B, C…';
      sectionLabel.appendChild(sectionInput);
      const rollLabel = document.createElement('label');
      rollLabel.textContent = 'Roll number';
      const rollInput = document.createElement('input');
      rollInput.name = 'rollNumber';
      rollInput.required = true;
      rollInput.maxLength = 32;
      rollInput.placeholder = 'Enter manually';
      rollLabel.appendChild(rollInput);
      const approve = document.createElement('button');
      approve.type = 'submit';
      approve.className = 'applied-primary';
      approve.textContent = 'Assign and approve student';
      assignmentForm.append(sectionLabel, rollLabel, approve);
      assignmentForm.addEventListener('submit', (event) => {
        event.preventDefault();
        updateApplication('approve-admission', '', {
          section: sectionInput.value.trim(),
          rollNumber: rollInput.value.trim()
        });
      });
      actionsPanel.appendChild(assignmentForm);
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

  async function openApplication(application) {
    currentApplication = application;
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

  async function updateApplication(updateType, value, assignment) {
    if (!currentApplication) return;
    try {
      const response = await send('updateApplication', {
        token,
        applicationId: currentApplication['Application ID'],
        updateType,
        value: value || '',
        ...(assignment || {})
      });
      await loadApplications();
      setStatus(updateType === 'approve-admission'
        ? `Student approved. Student ID ${response.studentId}; section ${response.section}; roll number ${response.rollNumber}.`
        : 'Application updated and audit history recorded.', 'success');
      const selected = applications.find((record) => record['Application ID'] === currentApplication['Application ID']);
      if (selected) {
        currentApplication = selected;
        createDetailList(selected);
        renderActions(selected);
        detailDialog.close();
        await openApplication(selected);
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
    document.querySelectorAll('.admin-table-column-filter').forEach((input) => { input.value = ''; input.hidden = true; });
    document.querySelectorAll('.admin-table-filter-toggle').forEach((button) => button.setAttribute('aria-expanded', 'false'));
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
    const isSuperAdmin = user.role === 'superadmin';
    [filterForm, feeFilterForm, studentRegisterFilters].forEach((form) => {
      const schoolFilter = form.elements.school;
      const label = schoolFilter.closest('[data-school-filter]');
      label.hidden = !isSuperAdmin;
      schoolFilter.disabled = !isSuperAdmin;
      schoolFilter.value = isSuperAdmin ? '' : user.school;
    });
    const schoolColumnFilter = document.querySelector('[data-filter-target="student-filter-school"]');
    document.querySelectorAll('[data-school-name-column]').forEach((column) => { column.hidden = !isSuperAdmin; });
    document.querySelectorAll('[data-superadmin-only]').forEach((column) => { column.hidden = !isSuperAdmin; });
    schoolColumnFilter.hidden = !isSuperAdmin;
    document.getElementById('student-filter-school').hidden = !isSuperAdmin;
    if (!isSuperAdmin) document.getElementById('student-filter-school').value = '';
    feeSection.hidden = !schoolAccess;
    document.querySelectorAll('[data-secure-admin-link]').forEach((link) => { link.hidden = !schoolAccess; });
    document.dispatchEvent(new CustomEvent('prayas:secure-admin-session', { detail: { token: token, user: user } }));
    if (schoolAccess) {
      loadApplications();
      loadFeePayments();
      loadStudentRegister();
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
    document.querySelectorAll('.admin-table-column-filter').forEach((input) => { input.value = ''; input.hidden = true; });
    document.querySelectorAll('.admin-table-filter-toggle').forEach((button) => button.setAttribute('aria-expanded', 'false'));
    tools.hidden = true;
    feeSection.hidden = true;
    document.querySelectorAll('[data-secure-admin-link]').forEach((link) => { link.hidden = true; });
    document.dispatchEvent(new CustomEvent('prayas:secure-admin-session', { detail: null }));
    document.getElementById('admissions-auth').hidden = false;
    bootstrapForm.hidden = true;
    loginForm.hidden = false;
    logoutButtons.forEach((button) => { button.hidden = true; });
    [filterForm, feeFilterForm, studentRegisterFilters].forEach((form) => {
      const schoolFilter = form.elements.school;
      schoolFilter.closest('[data-school-filter]').hidden = false;
      schoolFilter.disabled = false;
      schoolFilter.value = '';
    });
    document.querySelector('[data-filter-target="student-filter-school"]').hidden = false;
    document.querySelectorAll('[data-school-name-column]').forEach((column) => { column.hidden = false; });
    document.querySelectorAll('[data-superadmin-only]').forEach((column) => { column.hidden = true; });
    document.getElementById('student-filter-school').hidden = true;
    document.getElementById('student-filter-school').value = '';
    results.replaceChildren();
    count.textContent = '0 applications';
    feeCount.textContent = '0 payments';
    feeResults.replaceChildren();
    feeHistory.replaceChildren();
    students = [];
    if (studentRegisterResults) studentRegisterResults.innerHTML = '<tr><td colspan="7">Sign in to load students.</td></tr>';
    if (studentRegisterStatus) {
      studentRegisterStatus.textContent = 'Sign in to load the student register.';
      studentRegisterStatus.className = 'applied-status';
    }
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
      if (user.role !== 'superadmin') setFeeStatus(`Signed in as ${user.displayName || user.username}.`, 'success');
    } catch (error) {
      if (error.message.includes('session expired') || error.message.includes('Sign in')) signOut(false);
      setFeeStatus(error.message, 'error');
    }
  }

  function renderFeePayments(records) {
    const visibleRecords = records.filter((payment) => matchesColumnFilters('fee', {
      id: payment['Payment ID'], student: payment['Student Name'], className: payment.Class,
      section: payment.Section, period: payment['Fee Period'], amount: payment.Amount,
      method: `${payment['Payment Method'] || ''} ${payment['UTR Reference Number'] || ''}`,
      payment: payment['Payment Status'], match: matchingStatus(payment)
    }));
    feeResults.replaceChildren();
    feeCount.textContent = `${visibleRecords.length}${visibleRecords.length === 1000 ? '+' : ''} payment${visibleRecords.length === 1 ? '' : 's'}`;
    if (!visibleRecords.length) {
      const row = feeResults.insertRow();
      const cell = row.insertCell();
      cell.colSpan = user && user.role === 'superadmin' ? 11 : 10;
      cell.textContent = 'No fee payments match these filters.';
      return;
    }
    visibleRecords.forEach((payment) => {
      const row = feeResults.insertRow();
      if (String(payment['Payment Status'] || '').trim() === 'CASH – PENDING COLLECTION') {
        row.classList.add('is-cash-pending-collection');
      }
      [
        payment['Payment ID'], payment['Student Name'],
        ...(user && user.role === 'superadmin' ? [payment['School Name']] : []),
        payment.Class, payment.Section, payment['Fee Period'], payment.Amount,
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
      setStatus(`Institution admin ${response.username} created. Share the temporary password securely.`, 'success');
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
  studentRegisterFilters.addEventListener('submit', (event) => { event.preventDefault(); loadStudentRegister(); });
  studentRegisterFilters.elements.school.addEventListener('change', loadStudentRegister);
  document.querySelectorAll('.admin-table-filter-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.filterTarget);
      input.hidden = !input.hidden;
      button.setAttribute('aria-expanded', String(!input.hidden));
      if (!input.hidden) input.focus();
      const group = input.dataset.columnFilter;
      if (group === 'application') renderApplications(applications);
      if (group === 'fee') renderFeePayments(feePayments);
    });
  });
  document.querySelectorAll('.admin-table-column-filter').forEach((input) => {
    input.addEventListener('input', () => {
      if (input.dataset.columnFilter === 'application') renderApplications(applications);
      if (input.dataset.columnFilter === 'fee') renderFeePayments(feePayments);
    });
  });
  document.querySelectorAll('.student-register-filter-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.filterTarget);
      const opening = input.hidden;
      input.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
      if (opening) input.focus();
      filterStudentRegister();
    });
  });
  document.querySelectorAll('.student-register-column-filter').forEach((input) => {
    input.addEventListener('input', filterStudentRegister);
  });
  document.getElementById('student-register-reload').addEventListener('click', loadStudentRegister);
  document.getElementById('student-register-clear').addEventListener('click', () => {
    studentRegisterFilters.elements.search.value = '';
    document.querySelectorAll('.student-register-column-filter').forEach((input) => { input.value = ''; input.hidden = true; });
    document.querySelectorAll('.student-register-filter-toggle').forEach((button) => button.setAttribute('aria-expanded', 'false'));
    filterStudentRegister();
  });
  document.getElementById('applied-students-clear').addEventListener('click', () => { filterForm.reset(); loadApplications(); });
  document.getElementById('applied-students-export').addEventListener('click', exportApplications);
  logoutButtons.forEach((button) => button.addEventListener('click', () => signOut(true)));
  document.getElementById('application-detail-close').addEventListener('click', () => detailDialog.close());
  detailDialog.addEventListener('click', (event) => {
    if (event.target === detailDialog) detailDialog.close();
  });

  restoreAccess();
})();
