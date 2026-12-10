const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

for (const base of ["pages", "public/pages"]) {
  function backend() {
    const source = fs.readFileSync(path.join(__dirname, "..", base, "school-fund-management", "PAYMENT_STATEMENT_APPS_SCRIPT.js"), "utf8");
    const context = vm.createContext({});
    vm.runInContext(source, context);
    context.admissionAdminForToken_ = () => ({ role: "superadmin", username: "admin" });
    context.getTransactionMatchContext_ = () => { throw new Error("Bank transactions must not be read for cash"); };
    context.getTimestamp = () => "2026-12-01";
    context.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
    return context;
  }

  test(`${base}: cash lists and dashboard do not request transaction matching`, () => {
    const context = backend();
    const cash = Array(19).fill("");
    Object.assign(cash, { 0: "pay", 3: "student", 4: "2", 5: "bokakhat", 7: "V", 8: "2026-12", 9: "monthly", 10: 10, 11: "Cash", 14: "CASH – PENDING COLLECTION", 15: "PENDING VERIFICATION" });
    context.getFeePaymentSheet_ = () => ({ getLastRow: () => 2, getRange: () => ({ getDisplayValues: () => [cash] }) });
    context.verifiedStudentNames_ = () => ({ student: "Test" });
    const listed = context.listFeePayments_({ token: "test", matchingStatus: "NOT APPLICABLE" });
    assert.equal(listed.payments.length, 1);
    assert.equal(listed.payments[0]["Transaction Matching Status"], "NOT APPLICABLE");
    assert.equal(context.listFeePayments_({ token: "test", matchingStatus: "PENDING VERIFICATION" }).payments.length, 0);

    const application = Array(26).fill("");
    Object.assign(application, { 0: "app", 2: "Bokakhat Jatiya Bidyalaya", 15: "Cash", 17: "CASH – PENDING COLLECTION" });
    context.getAdmissionSheet_ = () => ({ getDataRange: () => ({ getDisplayValues: () => [context.ADMISSIONS_HEADERS, application] }) });
    assert.equal(context.listAdmissionApplications_({ token: "test" }).applications[0]["Transaction Matching Status"], "NOT APPLICABLE");

    context.Utilities = { formatDate: (date, timezone, format) => format === "yyyy" ? "2026" : "12" };
    context.Session = { getScriptTimeZone: () => "Asia/Kolkata" };
    context.studentFeeDate_ = () => "2026-12-01";
    context.feeOptionsForSource_ = () => [{ className: "V", monthlyFee: 10, yearlyFee: null }];
    context.getVerifiedPaymentSheet_ = () => ({ getLastRow: () => 1 });
    const dashboard = context.feeDashboardForStudent_({ studentId: "student", schoolKey: "bokakhat", className: "V", admissionDate: "2026-12-01" });
    assert.equal(dashboard.monthlyDues[0].status, "CASH – PENDING COLLECTION");
    assert.equal(dashboard.monthlyDues[0].matchingStatus, "NOT APPLICABLE");
    assert.equal(dashboard.outstandingAmount, 10);
  });

  test(`${base}: cash approval needs collection confirmation, UPI still needs a match`, () => {
    const context = backend();
    const row = Array(19).fill("");
    Object.assign(row, { 0: "pay", 3: "student", 4: "2", 5: "bokakhat", 7: "V", 8: "2026-12", 9: "monthly", 10: 10, 11: "Cash", 14: "CASH – PENDING COLLECTION" });
    const written = [];
    const paymentSheet = { getRange: () => ({ getValues: () => [row.slice()], setValues: (values) => written.push(values[0]) }) };
    const verifiedRows = [];
    const verifiedSheet = { appendRow: (values) => verifiedRows.push(values) };
    context.getFeePaymentSheet_ = () => paymentSheet;
    context.getVerifiedPaymentSheet_ = () => verifiedSheet;
    context.getPaymentAuditSheet_ = () => ({});
    context.appendPaymentAudit_ = () => {};
    context.findCellRow_ = (sheet) => sheet === paymentSheet ? 2 : 0;
    context.verifiedFeePeriodExists_ = () => false;
    context.Utilities = { getUuid: () => "12345678-1234-1234-1234-123456789abc" };
    const result = context.updateFeePayment_({ token: "test", paymentId: "pay", updateType: "approve-fee-payment" });
    assert.equal(result.paymentStatus, "VERIFIED / PAID");
    assert.equal(written[0][1], "NOT APPLICABLE");
    assert.equal(verifiedRows.length, 1);

    row[14] = "PENDING VERIFICATION";
    assert.throws(() => context.updateFeePayment_({ token: "test", paymentId: "pay", updateType: "approve-fee-payment" }), /Only a pending cash payment/);
    row[11] = "Google Pay";
    context.getTransactionMatchContext_ = () => ({});
    context.transactionMatchStatus_ = () => "NOT MATCHED";
    assert.throws(() => context.updateFeePayment_({ token: "test", paymentId: "pay", updateType: "approve-fee-payment" }), /must match both UTR and exact amount/);
    assert.equal(verifiedRows.length, 1);
  });

  test(`${base}: cash admission collection does not inspect bank transactions`, () => {
    const context = backend();
    const row = Array(26).fill("");
    Object.assign(row, { 0: "app", 2: "Bokakhat Jatiya Bidyalaya", 15: "Cash", 17: "CASH – PENDING COLLECTION" });
    const writes = [];
    context.getAdmissionSheet_ = () => ({ getRange: () => ({ getValues: () => [row.slice()], setValues: (values) => writes.push(values[0]) }) });
    context.getAdmissionAuditSheet_ = () => ({});
    context.appendAdmissionAudit_ = () => {};
    context.findCellRow_ = () => 2;
    const result = context.updateAdmissionApplication_({ token: "test", applicationId: "app", updateType: "mark-cash-collected" });
    assert.equal(result.matchingStatus, "NOT APPLICABLE");
    assert.equal(writes[0][0], "VERIFIED / PAID");
    assert.equal(writes[0][6], "NOT APPLICABLE");
  });

  test(`${base}: only Super Admin can save class fees`, () => {
    const context = backend();
    context.admissionAdminForToken_ = (token) => ({ role: token === "dedicated" ? "kabya-admin" : "superadmin", username: "admin" });
    const appended = [];
    context.cashSheet_ = () => ({
      getLastRow: () => 1,
      appendRow: (values) => appended.push(values)
    });
    context.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
    const config = { school: "kabya", freeAdmission: true, courses: [] };

    assert.equal(context.cashSaveClass_({ token: "admin", className: "Class I", monthlyFee: "25" }, config).ok, true);
    assert.equal(JSON.stringify(appended), JSON.stringify([["Class I", 25]]));
    assert.throws(
      () => context.cashSaveClass_({ token: "dedicated", className: "Class II", monthlyFee: "30" }, config),
      /Only the Super Admin can manage class fees/
    );
    assert.equal(appended.length, 1);
  });

  test(`${base}: monthly UPI approval rechecks the bank-date fine`, () => {
    const context = backend();
    const row = Array(21).fill("");
    Object.assign(row, { 0: "pay", 3: "student", 4: "2", 5: "bokakhat", 7: "V",
      8: "2027-04", 9: "monthly", 10: 110, 11: "UPI", 13: "123456789012",
      14: "PENDING VERIFICATION", 19: 100, 20: 10 });
    const paymentSheet = { getRange: () => ({ getValues: () => [row.slice()], setValues() {} }) };
    const verifiedRows = [];
    const verifiedSheet = { appendRow: (values) => verifiedRows.push(values) };
    context.getFeePaymentSheet_ = () => paymentSheet;
    context.getVerifiedPaymentSheet_ = () => verifiedSheet;
    context.getPaymentAuditSheet_ = () => ({});
    context.appendPaymentAudit_ = () => {};
    context.findCellRow_ = (sheet) => sheet === paymentSheet ? 2 : 0;
    context.verifiedFeePeriodExists_ = () => false;
    context.studentFeeDate_ = () => "2027-06-01";
    context.Utilities = { getUuid: () => "12345678-1234-1234-1234-123456789abc" };
    const transaction = { date: "2027-05-02", amount: 11000, type: "credit", school: "bokakhat" };
    context.getTransactionMatchContext_ = () => ({ byUtr: { "123456789012": [transaction] }, claimed: {} });
    const request = { token: "test", paymentId: "pay", updateType: "approve-fee-payment" };
    transaction.date = "2027-05-01";
    assert.throws(() => context.updateFeePayment_(request), /bank amount does not match/i);
    assert.equal(verifiedRows.length, 0);
    transaction.date = "2027-05-02";
    assert.equal(context.updateFeePayment_(request).paymentStatus, "VERIFIED / PAID");
    assert.equal(verifiedRows[0][9], 110);
  });
}
