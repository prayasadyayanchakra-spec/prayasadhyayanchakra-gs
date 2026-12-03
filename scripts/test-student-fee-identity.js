const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

for (const base of ["pages", "public/pages"]) {
  test(`${base}: lookup and payment identify students by school, class and roll`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);

    const row = (id, roll, school, className) => {
      const values = Array(19).fill("");
      values[0] = id;
      values[1] = roll;
      values[2] = school;
      values[3] = school;
      values[4] = id;
      values[11] = className;
      return values;
    };
    const rows = [
      row("student-v", "2", "bokakhat", "V"),
      row("student-vi", "2", "bokakhat", "VI"),
      row("student-other", "2", "brahmaputra", "V"),
      row("student-unique", "9", "bokakhat", "I")
    ];
    context.getVerifiedStudentSheet_ = () => ({
      getLastRow: () => rows.length + 1,
      getRange: () => ({ getDisplayValues: () => rows })
    });
    context.feeDashboardForStudent_ = (student) => ({ student });

    assert.equal(context.studentFeeDashboard_({ school: "bokakhat", className: " v ", rollNumber: "2" }).student.studentId, "student-v");
    assert.equal(context.studentFeeDashboard_({ school: "bokakhat", className: "VI", rollNumber: "2" }).student.studentId, "student-vi");
    assert.equal(context.studentFeeDashboard_({ school: "bokakhat", className: "I", rollNumber: "2" }).found, false);
    assert.equal(context.studentFeeDashboard_({ school: "bokakhat", rollNumber: "2" }).ambiguousClasses, true);
    assert.equal(context.studentFeeDashboard_({ rollNumber: "2" }).ambiguousSchools.length, 2);
    assert.equal(context.studentFeeDashboard_({ rollNumber: "9" }).student.studentId, "student-unique");
    assert.throws(() => context.findVerifiedStudentByRoll_("2", "bokakhat", "V", "student-vi"), /student record has changed/);

    rows.push(row("duplicate", "2", "bokakhat", "V"));
    assert.throws(() => context.studentFeeDashboard_({ school: "bokakhat", className: "V", rollNumber: "2" }), /Multiple verified students/);
    rows.pop();

    const stored = {};
    context.CacheService = { getScriptCache: () => ({ put: (key, value) => { stored[key] = value; }, get: (key) => stored[key] }) };
    context.Utilities = { getUuid: () => "12345678-1234-1234-1234-123456789abc" };
    context.readUpiIds_ = () => ({ bokakhat: "school@bank" });
    context.validateStudentFeePeriod_ = () => {};
    context.studentPeriodExists_ = () => false;
    context.quoteNativeFee_ = (school, className) => ({ className, amount: 10 });
    context.studentFeeDate_ = () => "2026-01-01";
    context.requiredText_ = (value) => String(value || "");
    context.getTimestamp = () => "2026-01-01";
    context.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
    const payments = [];
    context.getFeePaymentSheet_ = () => ({ appendRow: (values) => payments.push(values) });
    context.getPaymentAuditSheet_ = () => ({});
    context.findCellRow_ = () => 0;
    context.appendPaymentAudit_ = () => {};

    const payload = {
      school: "bokakhat", className: "V", rollNumber: "2", studentId: "student-v",
      feeType: "monthly", period: "2026-01", paymentMethod: "Google Pay"
    };
    const intent = context.createStudentFeePaymentIntent_(payload);
    assert.equal(JSON.parse(stored["student-fee-intent:" + intent.paymentReference]).studentId, "student-v");
    assert.throws(() => context.createStudentFeePaymentIntent_({ ...payload, studentId: "student-vi" }), /student record has changed/);
    context.submitStudentFeePayment_({ ...payload, amount: 10, paymentMethod: "Cash", submissionId: "12345678901234567890" });
    assert.equal(payments[0][3], "student-v");
    assert.equal(payments[0][15], "NOT APPLICABLE");
    assert.throws(() => context.submitStudentFeePayment_({ ...payload, studentId: "student-vi", paymentMethod: "Cash", submissionId: "12345678901234567890" }), /student record has changed/);
    assert.throws(() => context.submitStudentFeePayment_({ ...payload, className: "VI", paymentReference: intent.paymentReference, submissionId: "12345678901234567890" }), /student record has changed/);
    assert.throws(() => context.submitStudentFeePayment_({ ...payload, className: "VI", studentId: "student-vi", paymentReference: intent.paymentReference, submissionId: "12345678901234567890" }), /does not match the student/);
    assert.equal(payments.length, 1);

    const genericPayload = { ...payload, paymentMethod: "UPI", submissionId: "abcdefghij1234567890" };
    const genericIntent = context.createStudentFeePaymentIntent_(genericPayload);
    let matched;
    context.ensureUniqueUtr_ = (utr) => {
      if (utr === "DUPLICATE123") throw new Error("This UTR has already been submitted.");
    };
    context.getTransactionMatchContext_ = () => ({});
    context.transactionMatchStatus_ = (utr, amount, matchContext, owner, school) => {
      matched = { utr, amount, school };
      return "MATCHED";
    };
    const genericSubmission = { ...genericPayload, paymentReference: genericIntent.paymentReference };
    assert.throws(() => context.submitStudentFeePayment_({ ...genericSubmission, utr: "short" }), /valid UTR/);
    assert.throws(() => context.submitStudentFeePayment_({ ...genericSubmission, utr: "DUPLICATE123" }), /already been submitted/);
    assert.throws(() => context.submitStudentFeePayment_({ ...genericSubmission, paymentMethod: "Google Pay", utr: "123456789012" }), /payment method/);
    const genericResult = context.submitStudentFeePayment_({ ...genericSubmission, utr: "123456789012" });
    assert.deepEqual(matched, { utr: "123456789012", amount: 10, school: "bokakhat" });
    assert.equal(genericResult.paymentStatus, "PENDING VERIFICATION");
    assert.equal(genericResult.matchingStatus, "MATCHED");
    assert.equal(payments[1][11], "UPI");
    assert.equal(payments[1][13], "123456789012");
  });

  test(`${base}: April session and March renewal preserve earlier fee periods`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    let year = 2026;
    let month = 12;
    context.Utilities = { formatDate: (date, timezone, format) => format === "yyyy" ? String(year) : String(month) };
    context.Session = { getScriptTimeZone: () => "Asia/Kolkata" };
    context.studentFeeDate_ = () => `${year}-${String(month).padStart(2, "0")}-15`;
    context.feeOptionsForSource_ = () => [{ className: "V", monthlyFee: 50, yearlyFee: 100 }];
    const paidMonthly = Array(15).fill("");
    paidMonthly[2] = "existing";
    paidMonthly[7] = "2026-12";
    paidMonthly[8] = "monthly";
    paidMonthly[9] = 50;
    const paidYearly = Array(15).fill("");
    paidYearly[2] = "existing";
    paidYearly[7] = "2026-2027";
    paidYearly[8] = "yearly";
    paidYearly[9] = 100;
    const prepaidMonthly = Array(15).fill("");
    prepaidMonthly[2] = "existing";
    prepaidMonthly[7] = "2027-11";
    prepaidMonthly[8] = "monthly";
    prepaidMonthly[9] = 50;
    const verifiedRows = [paidMonthly, paidYearly, prepaidMonthly];
    context.getVerifiedPaymentSheet_ = () => ({
      getLastRow: () => verifiedRows.length + 1,
      getRange: () => ({ getDisplayValues: () => verifiedRows })
    });
    const pendingMonthly = Array(19).fill("");
    pendingMonthly[3] = "existing";
    pendingMonthly[8] = "2027-01";
    pendingMonthly[9] = "monthly";
    pendingMonthly[11] = "Cash";
    pendingMonthly[14] = "CASH – PENDING COLLECTION";
    context.getFeePaymentSheet_ = () => ({
      getLastRow: () => 2,
      getRange: () => ({ getDisplayValues: () => [pendingMonthly] })
    });
    context.getTransactionMatchContext_ = () => ({});
    const student = { studentId: "existing", schoolKey: "bokakhat", className: "V", admissionDate: "2026-12-01" };

    let result = context.feeDashboardForStudent_(student);
    assert.deepEqual(Array.from(result.yearlyDues, (due) => [due.period, due.status]), [["2026-2027", "PAID"], ["2027-2028", "UPCOMING"]]);
    assert.equal(result.monthlyDues[0].status, "PAID");
    assert.equal(result.monthlyDues[1].period, "2027-01");
    assert.equal(result.monthlyDues[1].status, "CASH – PENDING COLLECTION");
    assert.equal(result.monthlyDues[2].period, "2027-04");
    assert.equal(result.monthlyDues.some((due) => due.period === "2027-02" || due.period === "2027-03"), false);
    assert.throws(() => context.validateStudentFeePeriod_(student, "monthly", "2027-03"), /outside/);
    assert.doesNotThrow(() => context.validateStudentFeePeriod_(student, "monthly", "2027-04"));
    const unknownAdmission = { ...student, admissionDate: "" };
    const unknownResult = context.feeDashboardForStudent_(unknownAdmission);
    assert.equal(unknownResult.monthlyDues[0].period, "2026-12");
    assert.equal(unknownResult.monthlyDues[0].status, "PAID");
    assert.equal(unknownResult.monthlyDues[1].period, "2027-01");
    assert.equal(unknownResult.monthlyDues[1].status, "CASH – PENDING COLLECTION");
    assert.equal(result.monthlyDues.at(-1).period, "2027-11");
    assert.equal(result.monthlyDues.at(-1).status, "PAID");
    assert.throws(() => context.validateStudentFeePeriod_(student, "yearly", "2027-2028"), /not currently payable/);

    year = 2027;
    month = 2;
    result = context.feeDashboardForStudent_(student);
    assert.equal(result.yearlyDues[1].status, "UPCOMING");
    assert.throws(() => context.validateStudentFeePeriod_(student, "yearly", "2027-2028"), /not currently payable/);

    month = 3;
    result = context.feeDashboardForStudent_(student);
    assert.equal(context.currentSchoolYearStart_(), 2026);
    assert.deepEqual(Array.from(result.yearlyDues, (due) => [due.period, due.status]), [["2026-2027", "PAID"], ["2027-2028", "DUE"], ["2028-2029", "UPCOMING"]]);
    assert.equal(result.monthlyDues[0].status, "PAID");
    assert.equal(result.monthlyDues.find((due) => due.period === "2027-11").status, "PAID");
    assert.equal(result.monthlyDues.at(-1).period, "2028-03");
    assert.doesNotThrow(() => context.validateStudentFeePeriod_(student, "yearly", "2027-2028"));
    assert.throws(() => context.validateStudentFeePeriod_(student, "yearly", "2028-2029"), /not currently payable/);

    const newStudent = { studentId: "new", schoolKey: "bokakhat", className: "V", admissionDate: "2027-03-15" };
    result = context.feeDashboardForStudent_(newStudent);
    assert.equal(result.monthlyDues[0].period, "2027-04");
    assert.deepEqual(Array.from(result.yearlyDues, (due) => [due.period, due.status]), [["2028-2029", "UPCOMING"]]);
    assert.throws(() => context.validateStudentFeePeriod_(newStudent, "monthly", "2027-03"), /outside/);
    assert.throws(() => context.validateStudentFeePeriod_(newStudent, "yearly", "2027-2028"), /admission fee covers/);
    assert.doesNotThrow(() => context.validateStudentFeePeriod_(newStudent, "monthly", "2027-04"));
    month = 4;
    result = context.feeDashboardForStudent_(newStudent);
    assert.equal(result.monthlyDues[0].status, "DUE");
    assert.equal(result.monthlyDues.at(-1).period, "2028-03");
    const admissionPayment = Array(15).fill("");
    admissionPayment[2] = "new";
    admissionPayment[7] = "2027-2028";
    admissionPayment[8] = "admission";
    admissionPayment[9] = 75;
    verifiedRows.push(admissionPayment);
    result = context.feeDashboardForStudent_(newStudent);
    assert.deepEqual(Array.from(result.yearlyDues, (due) => due.period), ["2028-2029"]);
    assert.equal(result.paymentHistory[0].feeType, "admission");

    year = 2028;
    month = 2;
    assert.equal(context.feeDashboardForStudent_(newStudent).yearlyDues[0].status, "UPCOMING");
    assert.throws(() => context.validateStudentFeePeriod_(newStudent, "yearly", "2028-2029"), /not currently payable/);
    month = 3;
    assert.equal(context.feeDashboardForStudent_(newStudent).yearlyDues[0].status, "DUE");
    assert.doesNotThrow(() => context.validateStudentFeePeriod_(newStudent, "yearly", "2028-2029"));

    const recorded = [];
    context.Utilities.getUuid = () => "12345678-1234-1234-1234-123456789abc";
    context.getVerifiedPaymentSheet_ = () => ({ appendRow: (values) => recorded.push(values) });
    context.findCellRow_ = () => 0;
    context.getTimestamp = () => "2028-03-01";
    const application = Array(17).fill("");
    application[0] = "application";
    application[1] = "2027-03-15 10:00:00";
    application[2] = context.SCHOOL_FEE_SOURCES.bokakhat.name;
    application[14] = 75;
    context.recordAdmissionPayment_(application, "new", "2", { username: "admin" });
    assert.equal(recorded[0][7], "2027-2028");
    assert.equal(recorded[0][8], "admission");
  });

  test(`${base}: monthly fines use calendar days and start in April 2027`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    assert.equal(context.studentMonthlyFine_("2027-03", "2027-06-01"), 0);
    assert.equal(context.studentMonthlyFine_("2027-04", "2027-04-30"), 0);
    assert.equal(context.studentMonthlyFine_("2027-04", "2027-05-01"), 5);
    assert.equal(context.studentMonthlyFine_("2027-04", "2027-06-01"), 160);
    assert.equal(context.studentMonthlyFine_("2027-05", "2027-06-01"), 5);
    assert.equal(context.studentMonthlyFine_("2028-02", "2028-03-01"), 5);
    assert.equal(context.studentMonthlyFine_("2028-01", "2028-03-01"), 150);
    assert.throws(() => context.studentMonthlyFine_("2027-04", "2027-02-29"), /invalid/);
    assert.throws(() => context.studentMonthlyFine_("2027-13", "2027-05-01"), /invalid/);
  });

  test(`${base}: bank-date matching and cash freeze enforce the monthly fine`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    let today = "2027-06-01";
    context.studentFeeDate_ = () => today;
    context.findVerifiedStudentByRoll_ = () => ({ student: { studentId: "student", schoolKey: "bokakhat", schoolName: "School", className: "V", rollNumber: "2" } });
    context.validateStudentFeePeriod_ = () => {};
    context.studentPeriodExists_ = () => false;
    context.quoteNativeFee_ = () => ({ className: "V", amount: 100 });
    context.readUpiIds_ = () => ({ bokakhat: "school@bank" });
    context.Utilities = { getUuid: () => "12345678-1234-1234-1234-123456789abc" };
    const cache = {};
    context.CacheService = { getScriptCache: () => ({ put: (key, value) => { cache[key] = value; }, get: (key) => cache[key] }) };
    context.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    const rows = [];
    context.getFeePaymentSheet_ = () => ({ appendRow: (row) => rows.push(row) });
    context.getPaymentAuditSheet_ = () => ({});
    context.findCellRow_ = () => 0;
    context.appendPaymentAudit_ = () => {};
    context.getTimestamp = () => today;
    context.ensureUniqueUtr_ = () => {};
    let transactions = [];
    let claimed = {};
    context.getTransactionMatchContext_ = () => ({ byUtr: { "123456789012": transactions }, claimed });
    const payload = { studentId: "student", school: "bokakhat", className: "V", rollNumber: "2",
      feeType: "monthly", period: "2027-04", paymentMethod: "UPI", utr: "123456789012",
      submissionId: "12345678901234567890" };
    const intent = context.createStudentFeePaymentIntent_(payload);
    assert.equal(intent.amount, 260);
    const request = { ...payload, paymentReference: intent.paymentReference };
    assert.throws(() => context.submitStudentFeePayment_(request), /import the statement/);
    transactions = [{ date: "2027-04-30", amount: 10000, type: "credit", school: "bokakhat" }];
    const result = context.submitStudentFeePayment_(request);
    assert.equal(result.amount, 100);
    assert.deepEqual(Array.from(rows[0].slice(19)), [100, 0]);
    transactions = [{ date: "2027-05-02", amount: 11000, type: "credit", school: "bokakhat" }];
    assert.equal(context.submitStudentFeePayment_(request).amount, 110);
    assert.deepEqual(Array.from(rows[1].slice(19)), [100, 10]);
    transactions[0].amount = 10000;
    assert.throws(() => context.submitStudentFeePayment_(request), /bank amount does not match/i);
    transactions[0].amount = 11000;
    transactions.push({ ...transactions[0] });
    assert.throws(() => context.submitStudentFeePayment_(request), /ambiguous/);
    transactions.pop();
    transactions[0].date = "2027-02-29";
    assert.throws(() => context.submitStudentFeePayment_(request), /invalid/);
    transactions[0].date = "2027-06-02";
    assert.throws(() => context.submitStudentFeePayment_(request), /invalid/);
    transactions[0].date = "2027-05-02";
    claimed = { "123456789012": ["different-payment"] };
    assert.throws(() => context.submitStudentFeePayment_(request), /already used/);
    claimed = {};
    transactions[0].school = "mohuramukh";
    assert.throws(() => context.submitStudentFeePayment_(request), /import the statement/);

    context.getTransactionMatchContext_ = () => { throw new Error("Cash must not read bank transactions"); };
    const cash = { ...payload, paymentMethod: "Cash", amount: 260 };
    assert.equal(context.submitStudentFeePayment_(cash).amount, 260);
    assert.deepEqual(Array.from(rows[2].slice(19)), [100, 160]);
    today = "2027-06-02";
    assert.throws(() => context.submitStudentFeePayment_(cash), /amount has changed/);
  });

  test(`${base}: pending and paid amounts stay frozen; rejection resumes fine`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    context.Utilities = { formatDate: (date, timezone, format) => format === "yyyy" ? "2027" : "6" };
    context.Session = { getScriptTimeZone: () => "Asia/Kolkata" };
    context.studentFeeDate_ = () => "2027-06-01";
    context.feeOptionsForSource_ = () => [{ className: "V", monthlyFee: 100, yearlyFee: null }];
    const payment = Array(21).fill("");
    Object.assign(payment, { 0: "pay", 3: "student", 5: "bokakhat", 8: "2027-04", 9: "monthly",
      10: 110, 11: "Cash", 14: "CASH – PENDING COLLECTION", 19: 100, 20: 10 });
    const rows = [payment];
    const verified = [];
    context.getFeePaymentSheet_ = () => ({ getLastRow: () => rows.length + 1, getRange: () => ({ getDisplayValues: () => rows }) });
    context.getVerifiedPaymentSheet_ = () => ({ getLastRow: () => verified.length + 1, getRange: () => ({ getDisplayValues: () => verified }) });
    const student = { studentId: "student", schoolKey: "bokakhat", className: "V", admissionDate: "2027-03-01" };
    const dashboard = () => context.feeDashboardForStudent_(student);
    let result = dashboard();
    assert.equal(result.monthlyDues[0].amount, 110);
    assert.equal(result.monthlyDues[0].lateFine, 10);
    assert.equal(result.monthlyDues[1].amount, 105);
    assert.equal(result.outstandingAmount, 315);
    payment[14] = "REJECTED";
    result = dashboard();
    assert.equal(result.monthlyDues[0].amount, 260);
    assert.equal(result.monthlyDues[0].lateFine, 160);
    payment[14] = "REFUNDED";
    assert.equal(dashboard().monthlyDues[0].amount, 260);
    payment[14] = "VERIFIED / PAID";
    const paid = Array(15).fill("");
    Object.assign(paid, { 0: "pay", 2: "student", 7: "2027-04", 8: "monthly", 9: 110 });
    verified.push(paid);
    result = dashboard();
    assert.equal(result.monthlyDues[0].amount, 110);
    assert.equal(result.monthlyDues[0].lateFine, 10);
    payment[19] = "";
    payment[20] = "";
    result = dashboard();
    assert.equal(result.monthlyDues[0].amount, 110);
    assert.equal(result.monthlyDues[0].lateFine, null);
  });

  test(`${base}: fine columns migrate safely without overwriting existing data`, () => {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    const values = { 20: "", 21: "" };
    let data = "";
    let columns = 19;
    const sheet = {
      getLastRow: () => 2,
      getMaxColumns: () => columns,
      insertColumnsAfter: (after, count) => { assert.equal(after, 19); columns += count; },
      getRange: (row, column) => ({
        getDisplayValue: () => values[column],
        setValue: (value) => { values[column] = value; },
        getDisplayValues: () => [[data]]
      })
    };
    context.getOrCreateConfiguredSheet_ = () => sheet;
    context.getFeePaymentSheet_();
    assert.equal(columns, 21);
    assert.equal(values[20], "Monthly Base Fee");
    assert.equal(values[21], "Late Fine");
    values[21] = "Other";
    assert.throws(() => context.getFeePaymentSheet_(), /unexpected columns/);
    values[21] = "";
    data = "existing data";
    assert.throws(() => context.getFeePaymentSheet_(), /unnamed column/);
  });
}
