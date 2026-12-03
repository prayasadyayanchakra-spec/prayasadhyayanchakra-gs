(function () {
  const form = document.querySelector('[data-cash-admission]');
  if (!form) return;
  const prefix = form.dataset.cashAdmission;
  const select = form.elements.course;
  const button = form.querySelector('button[type="submit"]');
  const fee = document.getElementById(`${prefix}-admission-fee`);
  const status = document.getElementById(`${prefix}-admission-status`);
  const courseList = document.getElementById(`${prefix}-course-list`);
  const draftKey = `prayas-${prefix}-admission-id`;
  let courses = [];

  function submissionId() {
    let id = sessionStorage.getItem(draftKey);
    if (!id) {
      if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Secure submission IDs are unavailable.');
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      sessionStorage.setItem(draftKey, id);
    }
    return id;
  }

  function showFee() {
    const course = courses.find((item) => item.name === select.value);
    fee.textContent = course ? prefix === 'kabya' ? `No admission fee; monthly fee: ₹${course.monthlyFee}.` :
      `Admission: ₹${course.admissionFee}; monthly fee: ₹${course.monthlyFee}.` : '';
  }

  async function loadCourses() {
    status.textContent = 'Loading courses...';
    try {
      const response = await window.PACNativeForms.request(`${prefix}Courses`, {});
      courses = response.courses;
      if (courseList) {
        courseList.replaceChildren();
        courses.forEach((course) => {
          const row = courseList.insertRow();
          const values = prefix === 'kabya' ? [course.className, course.monthlyFee] :
            [course.className, course.instrument, course.admissionFee, course.monthlyFee];
          values.forEach((value) => {
            row.insertCell().textContent = value == null ? '—' : value;
          });
        });
      }
      select.replaceChildren(new Option('Select course', ''));
      courses.forEach((course) => select.add(new Option(course.label || course.name, course.name)));
      select.disabled = false;
      button.disabled = false;
      status.textContent = 'Select a course to apply.';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  select.addEventListener('change', showFee);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      const response = await window.PACNativeForms.request(`${prefix}SubmitAdmission`, { ...data, submissionId: submissionId() });
      form.reset();
      showFee();
      status.textContent = prefix === 'kabya'
        ? `Application ${response.applicationId}: ${response.status}. The dedicated admin will review it; monthly fees are paid in cash.`
        : `Application ${response.applicationId}: ${response.status}. Pay cash at the center for review.`;
      try {
        sessionStorage.removeItem(draftKey);
      } catch (error) {
        console.error(`Could not clear the saved ${prefix} submission:`, error);
        status.textContent += ' The saved submission ID could not be cleared; contact the center before applying again.';
      }
    } catch (error) {
      status.textContent = error.message;
    } finally { button.disabled = false; }
  });
  loadCourses();
})();
