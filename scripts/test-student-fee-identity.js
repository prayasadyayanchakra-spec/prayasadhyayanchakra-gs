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
    context.submitStudentFeePayment_({ ...payload, paymentMethod: "Cash", submissionId: "12345678901234567890" });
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
    context.getFeePaymentSheet_ = () => ({ getLastRow: () => 1 });
    context.getTransactionMatchContext_ = () => ({});
    const student = { studentId: "existing", schoolKey: "bokakhat", className: "V", admissionDate: "2026-12-01" };

    let result = context.feeDashboardForStudent_(student);
    assert.deepEqual(Array.from(result.yearlyDues, (due) => [due.period, due.status]), [["2026-2027", "PAID"], ["2027-2028", "UPCOMING"]]);
    assert.equal(result.monthlyDues[0].status, "PAID");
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
}
