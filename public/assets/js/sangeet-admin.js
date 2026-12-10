(function () {
  const section = document.getElementById('sangeet-admin-section');
  if (!section || !window.PACNativeForms) return;

  const status = document.getElementById('sangeet-admin-status');
  const nav = document.getElementById('sangeet-admin-nav');
  const coursesBody = document.getElementById('sangeet-admin-courses');
  const applicationsBody = document.getElementById('sangeet-admin-applications');
  const studentsBody = document.getElementById('sangeet-admin-students');
  const paymentsBody = document.getElementById('sangeet-admin-payments');
  const classForm = document.getElementById('sangeet-class-form');
  let session = null;
  let records = null;

  function setStatus(message, error) {
    status.textContent = message;
    status.className = `applied-status${error ? ' is-error' : ''}`;
  }

  function cell(row, value) {
    const td = row.insertCell();
    td.textContent = value == null || value === '' ? '—' : value;
    return td;
  }

  function actionButton(label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'applied-secondary';
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  function renderApplications(rows) {
    applicationsBody.replaceChildren();
    rows.forEach((application) => {
      const row = applicationsBody.insertRow();
      [application[0], application[2], application[3], application[4], application[5], application[6], application[7], application[8], application[9], application[10], application[11], application[15], application[12], application[17], application[18]].forEach((value) => cell(row, value));
      const actions = row.insertCell();
      if (application[18] === 'PENDING CASH' && session.user.role === 'sangeet-admin') {
        actions.append(actionButton('Confirm cash & approve', () => reviewAdmission(application[0], 'approve')));
        actions.append(actionButton('Decline', () => reviewAdmission(application[0], 'decline')));
      } else if (application[18] === 'PENDING CASH') {
        actions.textContent = 'Dedicated Sangeet admin approval required';
      }
    });
  }

  function renderStudents(rows) {
    studentsBody.replaceChildren();
    rows.forEach((student) => {
      const row = studentsBody.insertRow();
      [student[0], student[1], student[3], student[4], student[5], student[11], student[15], student[12], student[16]].forEach((value) => cell(row, value));
    });
  }

  function renderPayments(rows) {
    paymentsBody.replaceChildren();
    rows.forEach((payment) => {
      const row = paymentsBody.insertRow();
      [payment[0], payment[2], payment[3], payment[4], payment[5], payment[6], payment[7], payment[8], payment[10]].forEach((value) => cell(row, value));
      const actions = row.insertCell();
      if (payment[10] === 'PENDING CASH' && session.user.role === 'sangeet-admin') {
        actions.append(actionButton('Confirm cash & approve', () => reviewPayment(payment[0], 'approve')));
        actions.append(actionButton('Decline', () => reviewPayment(payment[0], 'decline')));
      }
    });
  }

  function renderCourses(courses) {
    coursesBody.replaceChildren();
    courses.forEach((course) => {
      const row = coursesBody.insertRow();
      [course.className, course.instrument, course.admissionFee, course.monthlyFee].forEach((value) => cell(row, value));
    });
  }

  async function load() {
    if (!session) return;
    setStatus('Loading Sangeet records…');
    try {
      records = await window.PACNativeForms.request('sangeetAdminRecords', { token: session.token });
      renderCourses(records.courses || []);
      renderApplications(records.applications || []);
      renderStudents(records.students || []);
      renderPayments(records.payments || []);
      setStatus(`Loaded ${(records.applications || []).length} applications, ${(records.students || []).length} students and ${(records.payments || []).length} payments.`);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function reviewAdmission(id, decision) {
    if (decision === 'approve' && !window.confirm('Confirm that admission cash has been collected?')) return;
    try {
      const result = await window.PACNativeForms.request('sangeetReviewAdmission', { token: session.token, id, decision, confirmCash: decision === 'approve' });
      setStatus(decision === 'approve' ? `Admission approved. Roll number assigned: ${result.rollNumber}.` : 'Admission declined.');
      await load();
    } catch (error) { setStatus(error.message, true); }
  }

  async function reviewPayment(id, decision) {
    if (decision === 'approve' && !window.confirm('Confirm that monthly fee cash has been collected?')) return;
    try {
      await window.PACNativeForms.request('sangeetReviewPayment', { token: session.token, id, decision, confirmCash: decision === 'approve' });
      setStatus(decision === 'approve' ? 'Monthly cash payment approved and verified.' : 'Payment declined.');
      await load();
    } catch (error) { setStatus(error.message, true); }
  }

  classForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!session || !session.user || session.user.role !== 'superadmin') {
      setStatus('Only the Super Admin can manage Sangeet class fees.', true);
      return;
    }
    if (!classForm.reportValidity()) return;
    try {
      await window.PACNativeForms.request('sangeetSaveClass', { token: session.token, ...Object.fromEntries(new FormData(classForm).entries()) });
      classForm.reset();
      await load();
    } catch (error) { setStatus(error.message, true); }
  });

  document.getElementById('sangeet-admin-reload').addEventListener('click', load);
  document.addEventListener('prayas:secure-admin-session', (event) => {
    session = event.detail;
    const allowed = session && ['superadmin', 'sangeet-admin'].includes(session.user.role);
    section.hidden = !allowed;
    nav.hidden = !allowed;
    classForm.hidden = !session || session.user.role !== 'superadmin';
    if (allowed) load();
  });
})();
