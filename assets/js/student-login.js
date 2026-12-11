(function () {
  const $ = (id) => document.getElementById(id);
  const login = $('student-login');
  const dashboard = $('student-dashboard');
  const form = $('student-login-form');
  let token = sessionStorage.getItem('prayasStudentToken') || '';
  const message = (text, type) => { const el = $('student-login-status'); el.textContent = text; el.className = `tms-status${type ? ` is-${type}` : ''}`; };
  const request = (action, payload) => window.PACNativeForms.request(action, payload);
  async function start() {
    if (!token) return;
    try {
      const response = await request('tmsStudentContext', { studentToken: token });
      const student = response.student;
      const attendance = response.attendance || {};
      login.hidden = true; dashboard.hidden = false;
      $('student-welcome').textContent = `Welcome, ${student.name}`;
      $('student-class').textContent = `${student.className || '—'} / ${student.section || '—'}`;
      $('student-attendance-total').textContent = attendance.total || 0;
      $('student-attendance-present').textContent = attendance.present || 0;
      $('student-attendance-absent').textContent = attendance.absent || 0;
      $('student-profile').textContent = `${student.name} · Student ID: ${student.studentId} · School: ${student.schoolId}`;
    } catch (error) { sessionStorage.removeItem('prayasStudentToken'); token = ''; message(error.message, 'error'); }
  }
  form.addEventListener('submit', async (event) => { event.preventDefault(); message('Signing in…'); try { const response = await request('tmsLoginStudent', Object.fromEntries(new FormData(form))); token = response.token; sessionStorage.setItem('prayasStudentToken', token); await start(); } catch (error) { message(error.message, 'error'); } });
  $('student-logout').addEventListener('click', () => { sessionStorage.removeItem('prayasStudentToken'); location.reload(); });
  start();
}());
