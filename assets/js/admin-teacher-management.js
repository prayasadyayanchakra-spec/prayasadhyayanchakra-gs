(function () {
  const section = document.getElementById('admin-tms-section');
  if (!section) return;
  let session = null;
  const teacherForm = document.getElementById('admin-tms-teacher-form');
  const studentForm = document.getElementById('admin-tms-student-form');
  const status = document.getElementById('admin-tms-status');
  const results = document.getElementById('admin-tms-results');
  const setStatus = (message, type) => { status.textContent = message; status.className = `applied-status${type ? ` is-${type}` : ''}`; };
  const request = (action, payload) => window.PACNativeForms.request(action, payload);
  const timetableSection = document.getElementById('admin-timetable-section');
  const timetableForm = document.getElementById('admin-timetable-assignment-form');
  const timetableDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let selectedDay = 'Monday';
  let timetableTeachers = [];
  let timetableFeeClasses = [];
  const timetableClassSelect = document.getElementById('admin-timetable-class');
  const classSubjectForm = document.getElementById('admin-class-subject-form');
  const classSubjectClassSelect = document.getElementById('admin-class-subject-class');
  const classSubjectInput = document.getElementById('admin-class-subjects');
  const classSubjectStatus = document.getElementById('admin-class-subject-status');
  const timetableSubjectsByClass = {};
  const timetableSubjectInput = timetableForm.elements.subject;
  const timetableSubjectSelect = document.createElement('select');
  timetableSubjectSelect.name = 'subject';
  timetableSubjectSelect.id = 'admin-timetable-subject';
  timetableSubjectSelect.required = true;
  timetableSubjectInput.replaceWith(timetableSubjectSelect);
  const timetableSectionSelect = timetableForm.querySelector('select[name="section"]');
  timetableSectionSelect.id = 'admin-timetable-section-select';
  const periodTimeField = timetableForm.elements.periodTime;
  const periodNumberInput = document.createElement('input');
  periodNumberInput.id = 'admin-timetable-period-number';
  periodNumberInput.type = 'number';
  periodNumberInput.readOnly = true;
  periodNumberInput.setAttribute('aria-label', 'Period number');
  const periodNumberLabel = document.createElement('label');
  periodNumberLabel.textContent = 'Period number';
  periodNumberLabel.appendChild(periodNumberInput);
  timetableForm.insertBefore(periodNumberLabel, timetableForm.querySelector('[name="teacherId"]').closest('label'));
  if (periodTimeField) periodTimeField.closest('label').hidden = true;
  const periodsConfiguredLabel = timetableForm.elements.weeklyPeriods.closest('label');
  if (periodsConfiguredLabel) {
    periodsConfiguredLabel.firstChild.textContent = 'Total periods per day';
    const help = document.createElement('small');
    help.textContent = 'This controls how many period columns appear for this class each day, for example 6.';
    periodsConfiguredLabel.appendChild(help);
  }
  const addPeriodButton = document.createElement('button');
  addPeriodButton.type = 'button';
  addPeriodButton.className = 'applied-primary';
  addPeriodButton.innerHTML = '<i class="fas fa-plus" aria-hidden="true"></i> Add Period / Assign Teacher';
  addPeriodButton.addEventListener('click', () => openTimetableEditor({ Weekday: selectedDay, 'Period ID': 'P1', 'Weekly Periods': 6 }));
  document.querySelector('.admin-timetable-actions').prepend(addPeriodButton);
  timetableForm.querySelector('h3').textContent = 'Add / Edit timetable assignment';
  function timetableClassSectionPairs() {
    return [...new Map(allAssignments().filter((assignment) => assignment.Class && assignment.Section).map((assignment) => [`${assignment.Class}||${assignment.Section}`, { className: String(assignment.Class), section: String(assignment.Section) }])).values()];
  }
  function updateTimetableSections(selectedSection = '') {
    const existingSections = timetableClassSectionPairs().filter((pair) => pair.className === timetableClassSelect.value).map((pair) => pair.section);
    const sections = [...new Set(['A', 'B', 'C', 'D', 'E', 'F', ...existingSections])];
    timetableSectionSelect.replaceChildren(new Option('Select section', ''), ...sections.map((section) => new Option(section, section)));
    timetableSectionSelect.value = sections.includes(String(selectedSection)) ? selectedSection : '';
  }
  function updateTimetableSubjects(selectedSubject = '') {
    const subjects = timetableSubjectsByClass[timetableClassSelect.value] || [];
    timetableSubjectSelect.replaceChildren(new Option(subjects.length ? 'Select subject' : 'Add class subjects first', ''), ...subjects.map((subject) => new Option(subject, subject)));
    timetableSubjectSelect.value = subjects.includes(String(selectedSubject)) ? selectedSubject : '';
  }
  function updateTimetableClassOptions(selectedClass = '', selectedSection = '') {
    const assignmentClasses = timetableClassSectionPairs().map((pair) => pair.className);
    const classes = timetableFeeClasses.length ? timetableFeeClasses : [...new Set(assignmentClasses)];
    timetableClassSelect.replaceChildren(new Option('Select class', ''), ...classes.map((className) => new Option(className, className)));
    timetableClassSelect.value = classes.includes(String(selectedClass)) ? selectedClass : '';
    updateTimetableSections(selectedSection);
  }
  timetableClassSelect.addEventListener('change', () => { updateTimetableSections(); updateTimetableSubjects(); });
  async function loadTimetableFeeClasses() {
    timetableFeeClasses = [];
    const schoolValue = String(session && session.user && session.user.school || '').trim().toLowerCase();
    const school = schoolValue.includes('bokakhat') ? 'bokakhat' : schoolValue.includes('brahmaputra') ? 'brahmaputra' : schoolValue.includes('mohuramukh') ? 'mohuramukh' : schoolValue;
    if (!school) return;
    const response = await request('nativeFeeOptions', { source: school });
    timetableFeeClasses = [...new Set((response.classes || []).map((item) => String(item.className || '').trim()).filter(Boolean))];
  }
  async function loadTimetableSubjects() {
    Object.keys(timetableSubjectsByClass).forEach((key) => delete timetableSubjectsByClass[key]);
    const school = String(session && session.user && session.user.school || '').trim();
    if (!school) return;
    const response = await request('tmsClassSubjects', { token: session.token });
    (response.classes || []).forEach((entry) => { timetableSubjectsByClass[String(entry.className)] = (entry.subjects || []).map((subject) => String(subject).trim()).filter(Boolean); });
  }
  function renderClassSubjectEditor() {
    if (!classSubjectClassSelect) return;
    const classes = timetableFeeClasses.length ? timetableFeeClasses : [...new Set(timetableClassSectionPairs().map((pair) => pair.className))];
    const selected = classSubjectClassSelect.value;
    classSubjectClassSelect.replaceChildren(new Option('Select class', ''), ...classes.map((className) => new Option(className, className)));
    classSubjectClassSelect.value = classes.includes(selected) ? selected : '';
    classSubjectInput.value = selected ? (timetableSubjectsByClass[selected] || []).join(', ') : '';
  }
  function showTopSchoolBrand(schoolKey) { const logos = { bokakhat: ['Bokakhat Jatiya Bidyalaya', '../assets/images/SCHOOLS/s1l.png', 'Bokakhat, Assam'], brahmaputra: ['Brahmaputra Jatiya Bidyalaya', '../assets/images/SCHOOLS/s2l.png', 'Rongagora, Assam'], mohuramukh: ['Mohuramukh Jatiya Bidyalaya', '../assets/images/SCHOOLS/s3l.jpg', 'Mohuramukh, Assam'] }; const school = logos[String(schoolKey || '').toLowerCase()]; if (!school) return; document.getElementById('admin-school-top-brand').hidden = false; document.getElementById('admin-school-top-logo').src = school[1]; document.getElementById('admin-school-top-logo').alt = `${school[0]} logo`; document.getElementById('admin-school-top-name').textContent = school[0]; document.getElementById('admin-school-top-subtitle').textContent = school[2]; }
  function showSchoolBrand(schoolKey) { const logos = { bokakhat: ['Bokakhat Jatiya Bidyalaya', '../assets/images/SCHOOLS/s1l.png', 'Bokakhat, Assam'], brahmaputra: ['Brahmaputra Jatiya Bidyalaya', '../assets/images/SCHOOLS/s2l.png', 'Rongagora, Assam'], mohuramukh: ['Mohuramukh Jatiya Bidyalaya', '../assets/images/SCHOOLS/s3l.jpg', 'Mohuramukh, Assam'] }; const school = logos[String(schoolKey || '').toLowerCase()]; if (!school) return; document.getElementById('admin-tms-school-brand').hidden = false; document.getElementById('admin-tms-school-logo').src = school[1]; document.getElementById('admin-tms-school-logo').alt = `${school[0]} logo`; document.getElementById('admin-tms-school-name').textContent = school[0]; document.getElementById('admin-tms-school-subtitle').textContent = school[2]; }
  async function load() {
    if (!session || !session.token) return;
    try {
      const response = await request('tmsTeacherRequests', { token: session.token });
      const teachers = response.teachers || [];
      timetableTeachers = teachers;
      try { await loadTimetableFeeClasses(); } catch (error) { setStatus(`Fee-structure classes could not be loaded; existing timetable classes remain available. ${error.message}`, 'error'); }
      try { await loadTimetableSubjects(); } catch (error) { Object.keys(timetableSubjectsByClass).forEach((key) => delete timetableSubjectsByClass[key]); setStatus(`No saved class subjects were loaded yet. Add them below. ${error.message}`, 'error'); }
      renderTimetable(teachers);
      renderClassSubjectEditor();
      const showSchoolColumn = session.user.role === 'superadmin';
      document.querySelectorAll('[data-tms-school-column]').forEach((cell) => { cell.hidden = !showSchoolColumn; });
      const select = document.getElementById('admin-tms-teacher-select');
      select.replaceChildren(...teachers.filter((teacher) => teacher.Status === 'APPROVED').map((teacher) => new Option(`${teacher.Name} · ${teacher.Email}`, teacher['Teacher ID'])));
      results.replaceChildren();
      teachers.forEach((teacher) => {
        const row = results.insertRow();
        [teacher.Name, teacher['School ID'], teacher.Email, teacher.Status, (teacher.assignments || []).length].forEach((value, index) => { const cell = row.insertCell(); cell.textContent = value || '0'; if (index === 1) cell.hidden = !showSchoolColumn; });
        const action = row.insertCell();
        if (session.user.role === 'superadmin' && teacher.Status === 'PENDING') {
          ['APPROVED', 'REJECTED'].forEach((decision) => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'applied-secondary'; button.textContent = decision[0] + decision.slice(1).toLowerCase();
            button.addEventListener('click', () => review(teacher['Teacher ID'], decision)); action.appendChild(button);
          });
        }
      });
    } catch (error) { setStatus(error.message, 'error'); }
  }
  function allAssignments() { return timetableTeachers.flatMap((teacher) => (teacher.assignments || []).map((assignment) => ({ ...assignment, teacherName: teacher.Name, teacherEmail: teacher.Email }))); }
  function renderTimetable(teachers) {
    const teacherSelect = document.getElementById('admin-timetable-teacher');
    teacherSelect.replaceChildren(...teachers.filter((teacher) => teacher.Status === 'APPROVED').map((teacher) => new Option(`${teacher.Name} · ${teacher.Email}`, teacher['Teacher ID'])));
    updateTimetableClassOptions();
    updateTimetableSubjects();
    const dayHost = document.getElementById('admin-timetable-days');
    dayHost.replaceChildren(...timetableDays.map((day) => { const button = document.createElement('button'); button.type = 'button'; button.className = `admin-timetable-day${day === selectedDay ? ' is-selected' : ''}`; button.textContent = day; button.setAttribute('aria-selected', String(day === selectedDay)); button.addEventListener('click', () => { selectedDay = day; renderTimetable(timetableTeachers); }); return button; }));
    document.getElementById('admin-timetable-selected').textContent = `Selected: ${selectedDay}`;
    const assignments = allAssignments();
    const groups = [...new Map(assignments.map((a) => [`${a.Class}||${a.Section}`, { className: a.Class, section: a.Section, periods: Number(a['Weekly Periods']) || 1 }])).values()];
    groups.forEach((group) => { assignments.filter((a) => a.Class === group.className && a.Section === group.section).forEach((a) => { const p = Number(String(a['Period ID'] || '').replace(/^P/i, '')); if (p > group.periods) group.periods = p; }); });
    const maxPeriods = Math.max(1, ...groups.map((group) => group.periods));
    const head = document.getElementById('admin-timetable-head'); head.innerHTML = `<tr><th>Class / Section</th>${Array.from({ length: maxPeriods }, (_, i) => `<th>Period ${i + 1}</th>`).join('')}</tr>`;
    const body = document.getElementById('admin-timetable-body'); body.replaceChildren();
    if (!groups.length) { const row = body.insertRow(); const cell = row.insertCell(); cell.colSpan = maxPeriods + 1; cell.textContent = 'Add a teacher assignment to create timetable rows.'; return; }
    groups.forEach((group) => { const row = body.insertRow(); row.insertCell().textContent = `${group.className} – ${group.section}`; for (let index = 1; index <= maxPeriods; index += 1) { const cell = row.insertCell(); cell.className = 'admin-timetable-cell'; const assignment = assignments.find((a) => a.Class === group.className && a.Section === group.section && String(a.Weekday || 'Monday') === selectedDay && String(a['Period ID'] || `P${index}`) === `P${index}`); if (assignment) { const strong = document.createElement('strong'); strong.textContent = assignment.Subject; const detail = document.createElement('small'); detail.textContent = `${assignment.teacherName}${assignment['Period Time'] ? ` · ${assignment['Period Time']}` : ''}`; const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'admin-timetable-edit'; edit.textContent = 'Edit'; edit.addEventListener('click', () => openTimetableEditor(assignment)); const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove'; remove.addEventListener('click', () => removeTimetableAssignment(assignment)); cell.append(strong, detail); if (session.user.role === 'school-admin') cell.append(edit, remove); } else if (session.user.role === 'school-admin') { const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Assign Teacher'; button.addEventListener('click', () => openTimetableEditor({ Class: group.className, Section: group.section, 'Period ID': `P${index}`, Weekday: selectedDay, 'Weekly Periods': group.periods })); cell.appendChild(button); } } });
  }
  function openTimetableEditor(assignment) { timetableForm.hidden = false; const values = { assignmentId: assignment['Assignment ID'] || '', weekday: selectedDay, periodId: assignment['Period ID'] || 'P1', teacherId: assignment['Teacher ID'] || '', subject: assignment.Subject || '', className: assignment.Class || '', section: assignment.Section || '', weeklyPeriods: assignment['Weekly Periods'] || 6 }; periodNumberInput.value = Number(String(values.periodId).replace(/^P/i, '')) || 1; updateTimetableClassOptions(values.className, values.section); updateTimetableSubjects(values.subject); Object.entries(values).forEach(([name, value]) => { const field = timetableForm.elements[name]; if (field && name !== 'className' && name !== 'section' && name !== 'subject') field.value = value; }); timetableForm.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  async function removeTimetableAssignment(assignment) { if (!window.confirm('Remove this timetable assignment?')) return; try { await request('tmsRemoveTeacherAssignment', { token: session.token, assignmentId: assignment['Assignment ID'] }); setStatus('Timetable assignment removed.', 'success'); await load(); } catch (error) { setStatus(error.message, 'error'); } }
  async function review(teacherId, decision) {
    try { await request('tmsReviewTeacher', { token: session.token, teacherId, decision }); setStatus(`Teacher ${decision.toLowerCase()}.`, 'success'); await load(); }
    catch (error) { setStatus(error.message, 'error'); }
  }
  teacherForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try { await request('tmsSubmitTeacher', { token: session.token, ...Object.fromEntries(new FormData(teacherForm)) }); teacherForm.reset(); setStatus('Teacher submitted and kept pending until Super Admin approval.', 'success'); await load(); }
    catch (error) { setStatus(error.message, 'error'); }
  });
  if (studentForm) studentForm.addEventListener('submit', async (event) => { event.preventDefault(); try { await request('tmsCreateStudentAccount', { token: session.token, ...Object.fromEntries(new FormData(studentForm)) }); studentForm.reset(); setStatus('Student login created. Share the User ID and password with the student.', 'success'); } catch (error) { setStatus(error.message, 'error'); } });
  document.getElementById('admin-tms-refresh').addEventListener('click', load);
  document.getElementById('admin-timetable-refresh').addEventListener('click', load);
  document.getElementById('admin-timetable-cancel').addEventListener('click', () => { timetableForm.hidden = true; });
  document.getElementById('admin-timetable-save').addEventListener('click', () => { setStatus('Timetable changes are saved as each cell is submitted.', 'success'); });
  document.getElementById('admin-timetable-clear').addEventListener('click', async () => { if (!session || session.user.role !== 'school-admin' || !window.confirm(`Clear all assignments for ${selectedDay}?`)) return; try { const targets = allAssignments().filter((assignment) => String(assignment.Weekday || 'Monday') === selectedDay); await Promise.all(targets.map((assignment) => request('tmsRemoveTeacherAssignment', { token: session.token, assignmentId: assignment['Assignment ID'] }))); setStatus(`${selectedDay} timetable cleared.`, 'success'); await load(); } catch (error) { setStatus(error.message, 'error'); } });
  document.getElementById('admin-timetable-copy').addEventListener('click', async () => { if (!session || session.user.role !== 'school-admin') return; const target = window.prompt('Copy this timetable to which day? Monday, Tuesday, Wednesday, Thursday, Friday, or Saturday'); if (!timetableDays.includes(target) || target === selectedDay) return; try { const source = allAssignments().filter((assignment) => String(assignment.Weekday || 'Monday') === selectedDay); await Promise.all(source.map((assignment) => request('tmsAssignTeacher', { token: session.token, assignmentId: '', teacherId: assignment['Teacher ID'], subject: assignment.Subject, className: assignment.Class, section: assignment.Section, weeklyPeriods: assignment['Weekly Periods'], weekday: target, periodId: assignment['Period ID'], classId: assignment['Class ID'], sectionId: assignment['Section ID'], subjectId: assignment['Subject ID'] }))); setStatus(`Copied ${selectedDay} timetable to ${target}.`, 'success'); await load(); } catch (error) { setStatus(error.message, 'error'); } });
  classSubjectClassSelect.addEventListener('change', renderClassSubjectEditor);
  classSubjectForm.addEventListener('submit', async (event) => { event.preventDefault(); classSubjectStatus.textContent = 'Saving class subjects...'; try { const values = Object.fromEntries(new FormData(classSubjectForm)); const response = await request('tmsSaveClassSubjects', { token: session.token, className: values.className, subjects: values.subjects }); timetableSubjectsByClass[response.className] = response.subjects; timetableSubjectSelect.value = ''; updateTimetableSubjects(); classSubjectStatus.textContent = `Subjects saved for ${response.className}.`; classSubjectStatus.className = 'applied-status is-success'; renderClassSubjectEditor(); } catch (error) { classSubjectStatus.textContent = error.message; classSubjectStatus.className = 'applied-status is-error'; } });
  timetableForm.addEventListener('submit', async (event) => { event.preventDefault(); try { const values = Object.fromEntries(new FormData(timetableForm)); delete values.periodTime; await request('tmsAssignTeacher', { token: session.token, ...values }); timetableForm.reset(); periodNumberInput.value = ''; timetableForm.hidden = true; setStatus('Timetable cell saved.', 'success'); await load(); } catch (error) { setStatus(error.message, 'error'); } });
  document.addEventListener('prayas:secure-admin-session', (event) => {
    session = event.detail;
    const allowed = session && session.token && ['superadmin', 'school-admin'].includes(session.user.role);
    document.body.classList.toggle('school-admin-compact', Boolean(allowed && session.user.role === 'school-admin'));
    section.hidden = !allowed;
    timetableSection.hidden = !allowed;
    if (!allowed) return;
    showSchoolBrand(session.user.school);
    showTopSchoolBrand(session.user.school);
    document.getElementById('admin-tms-scope').textContent = session.user.role === 'superadmin' ? 'Super Admin · all schools' : `School Admin · ${session.user.school}`;
    teacherForm.hidden = session.user.role !== 'school-admin';
    classSubjectForm.hidden = session.user.role !== 'school-admin';
    load();
  });
  const savedAdminToken = window.PACNativeForms.getAdminSessionToken();
  if (savedAdminToken) request('adminSession', { token: savedAdminToken }).then((response) => {
    document.dispatchEvent(new CustomEvent('prayas:secure-admin-session', { detail: { token: savedAdminToken, user: response.user } }));
  }).catch(() => {});
})();
