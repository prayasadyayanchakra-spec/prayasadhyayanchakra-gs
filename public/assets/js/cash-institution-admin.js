(function () {
  function initCashAdmin(prefix, role, label) {
  const section = document.getElementById(`${prefix}-admin-section`);
  if (!section) return;
  const nav = document.getElementById(`${prefix}-admin-nav`);
  const status = document.getElementById(`${prefix}-admin-status`);
  const form = document.getElementById(`${prefix}-payment-form`);
  const classForm = document.getElementById(`${prefix}-class-form`);
  const amountLabel = document.getElementById(`${prefix}-payment-amount`);
  const coursesBody = document.getElementById(`${prefix}-admin-courses`);
  const applicationsBody = document.getElementById(`${prefix}-admin-applications`);
  const studentsBody = document.getElementById(`${prefix}-admin-students`);
  const paymentsBody = document.getElementById(`${prefix}-admin-payments`);
  let token = '';
  let dedicated = false;
  let superAdmin = false;
  let courses = [];
  let students = [];

  function message(text, error) {
    status.textContent = text;
    status.className = `applied-status${error ? ' is-error' : ''}`;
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

  function selectedCourse() {
    const student = students.find((item) => item[0] === form.elements.studentId.value);
    return student && courses.find((course) => course.name.toLowerCase() === student[3].toLowerCase());
  }

  function courseLabel(name) {
    const course = courses.find((item) => item.name.toLowerCase() === String(name).toLowerCase());
    return course ? course.label || course.name : name;
  }

  function showAmount() {
    const course = selectedCourse();
    amountLabel.textContent = course ? `Current monthly fee: ₹${course.monthlyFee}.` : 'Select a student with a configured course.';
  }

  async function review(id, decision, button) {
    if (!window.confirm(decision === 'approve'
      ? prefix === 'kabya' ? 'Approve this admission? There is no admission fee.' : 'Confirm the admission fee was received in cash and approve?'
      : 'Decline this application?')) return;
    const currentToken = token;
    button.disabled = true;
    try {
      const result = await window.PACNativeForms.request(`${prefix}ReviewAdmission`, { token: currentToken, id, decision, confirmCash: decision === 'approve' && prefix !== 'kabya' });
      if (token !== currentToken) return;
      if (await load()) message(result.studentId ? `Approved. Student ID: ${result.studentId}.` : 'Review saved.');
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  }

  function render(response) {
    courses = response.courses;
    students = response.students;
    [coursesBody, applicationsBody, studentsBody, paymentsBody].forEach((body) => body.replaceChildren());
    if (!courses.length) empty(coursesBody, 3);
    courses.forEach((course) => row(coursesBody, [course.label || course.name, course.admissionFee, course.monthlyFee]));
    if (!response.applications.length) empty(applicationsBody, 8);
    response.applications.slice().reverse().forEach((application) => {
      const result = row(applicationsBody, [application[0], application[2], application[3], application[4], courseLabel(application[5]), application[6], application[7]]);
      const cell = result.insertCell();
      const pending = application[7] === (prefix === 'kabya' ? 'PENDING REVIEW' : 'PENDING CASH');
      if (dedicated && pending) {
        ['approve', 'decline'].forEach((decision) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'applied-secondary';
          button.textContent = decision === 'approve' ? prefix === 'kabya' ? 'Approve' : 'Confirm cash & approve' : 'Decline';
          button.addEventListener('click', () => review(application[0], decision, button));
          cell.appendChild(button);
        });
      } else cell.textContent = pending ? 'Dedicated admin only' : 'Reviewed';
    });
    if (!students.length) empty(studentsBody, 5);
    students.forEach((student) => row(studentsBody, [student[0], student[1], student[2], courseLabel(student[3]), student[4]]));
    if (!response.payments.length) empty(paymentsBody, 8);
    response.payments.slice().reverse().forEach((payment) => row(paymentsBody, [payment[0], payment[2], courseLabel(payment[3]), payment[4], payment[5], payment[6], payment[7], payment[8]]));
    const previous = form.elements.studentId.value;
    form.elements.studentId.replaceChildren(new Option('Select student', ''));
    students.forEach((student) => form.elements.studentId.add(new Option(`${student[1]} · ${courseLabel(student[3])} · ${student[0]}`, student[0])));
    form.elements.studentId.value = previous;
    showAmount();
  }

  async function load() {
    if (!token) return false;
    const currentToken = token;
    message(`Loading ${label} records...`);
    try {
      const response = await window.PACNativeForms.request(`${prefix}AdminRecords`, { token: currentToken });
      if (token !== currentToken) return false;
      render(response);
      message('Records loaded.');
      return true;
    } catch (error) {
      if (token === currentToken) message(error.message, true);
      return false;
    }
  }

  function submissionId(key) {
    let id = sessionStorage.getItem(key);
    if (!id) {
      if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Secure submission IDs are unavailable.');
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  form.elements.studentId.addEventListener('change', showAmount);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!dedicated || !form.reportValidity()) return;
    const course = selectedCourse();
    if (!course) { message('The student course is not configured. Refresh and check the course fees.', true); return; }
    const studentId = form.elements.studentId.value;
    const period = form.elements.period.value;
    if (!window.confirm(`Confirm receipt of ₹${course.monthlyFee} in cash for ${period}?`)) return;
    const key = `prayas-${prefix}-payment:${studentId}:${period}`;
    const currentToken = token;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await window.PACNativeForms.request(`${prefix}RecordPayment`, {
        token: currentToken, studentId, period, expectedAmount: course.monthlyFee, confirmCash: true, submissionId: submissionId(key)
      });
      if (token !== currentToken) return;
      let cleared = true;
      try { sessionStorage.removeItem(key); } catch (error) { cleared = false; console.error(`Could not clear the saved ${label} payment:`, error); }
      if (await load()) message(`Payment ${result.paymentId} recorded: ₹${result.amount}.${cleared ? '' : ' The saved submission ID could not be cleared.'}`, !cleared);
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  });
  if (classForm && prefix !== 'sangeet') classForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!superAdmin) { message('Only the Super Admin can manage class fees.', true); return; }
    if (!classForm.reportValidity()) return;
    const currentToken = token;
    const button = classForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await window.PACNativeForms.request(`${prefix}SaveClass`, { ...Object.fromEntries(new FormData(classForm).entries()), token: currentToken });
      if (token !== currentToken) return;
      classForm.reset();
      if (await load()) message(prefix === 'sangeet' ? 'Class and instrument saved.' : 'Class saved.');
    } catch (error) {
      if (token === currentToken) message(error.message, true);
    } finally { button.disabled = false; }
  });
  document.getElementById(`${prefix}-admin-reload`).addEventListener('click', load);
  document.addEventListener('prayas:secure-admin-session', (event) => {
    const session = event.detail;
    dedicated = Boolean(session && session.user && session.user.role === role && session.user.school === prefix);
    superAdmin = Boolean(session && session.token && session.user && session.user.role === 'superadmin');
    const allowed = session && session.token && session.user && (dedicated || session.user.role === 'superadmin');
    token = allowed ? session.token : '';
    section.hidden = !allowed;
    nav.hidden = !allowed;
    form.hidden = !dedicated;
    if (classForm) { classForm.hidden = !superAdmin; classForm.reset(); }
    form.reset();
    courses = [];
    students = [];
    [coursesBody, applicationsBody, studentsBody, paymentsBody].forEach((body) => body.replaceChildren());
    if (allowed) load();
    else status.textContent = '';
  });
  }
  initCashAdmin('computer', 'computer-admin', 'Computer Education');
  initCashAdmin('sangeet', 'sangeet-admin', 'Sangeet');
  initCashAdmin('kabya', 'kabya-admin', 'Kabya Kanan');
})();
