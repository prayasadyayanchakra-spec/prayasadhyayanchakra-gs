# Cash Payment Verification & Fee Collection System
## Implementation Guide

This guide provides step-by-step instructions to implement the new cash-only student verification and fee collection workflow.

---

## Overview of Changes

### Current Flow
- Student submits admission with UPI/Cash
- UPI: Requires UTR verification from TRANSACTIONS sheet
- Cash: Requires manual admin verification

### New Flow
- **Admission (CASH)**: Auto-verify student → move to VERIFIED_STUDENTS
- **Fee Payment**: Only verified students can access
- **Fee Payment (CASH)**: Admin approves amount → auto-verify payment
- **Fee Payment (UPI)**: Verify UTR in TRANSACTIONS → auto-verify payment

---

## Part 1: Google Apps Script Backend Changes

### 1.1 Update VERIFIED_STUDENTS Sheet Structure
Ensure your VERIFIED_STUDENTS sheet has these columns:
```
A: StudentID
B: RollNumber
C: FullName
D: SchoolKey
E: SchoolName
F: ClassName
G: Phone
H: Email
I: Address
J: AdmissionDate
K: AdmissionReference
L: PaymentMethod
M: AmountPaid
N: Status (VERIFIED/ACTIVE/INACTIVE)
```

### 1.2 Modify `submitAdmission` Function in Apps Script

Add auto-verification logic for CASH payments:

```javascript
function submitAdmission(payload) {
  // ... existing code ...
  
  // After successful submission, if payment method is CASH:
  if (payload.paymentMethod === 'Cash') {
    // Admin will approve amount in dashboard
    // Set status to PENDING_CASH_VERIFICATION initially
    sheet.appendRow([
      payload.submissionId,
      payload.aadhaar,
      payload.fullName,
      payload.school,
      payload.className,
      payload.phone,
      payload.paymentMethod,
      'PENDING_CASH_VERIFICATION',
      new Date()
    ]);
  }
  
  return {
    submissionId: payload.submissionId,
    studentName: payload.fullName,
    applicationId: payload.submissionId,
    paymentStatus: payload.paymentMethod === 'Cash' ? 'CASH_PENDING_APPROVAL' : 'PENDING_VERIFICATION',
    applicationStatus: 'SUBMITTED'
  };
}
```

### 1.3 Create New Function: `approveCashAdmission`

This function is called by admin dashboard when approving cash payments:

```javascript
function approveCashAdmission(payload) {
  // payload contains:
  // - applicationId
  // - approvedAmount
  // - expectedAmount
  
  if (Math.abs(payload.approvedAmount - payload.expectedAmount) > 0.01) {
    throw new Error('Amount mismatch: expected ₹' + payload.expectedAmount + 
                    ' but received ₹' + payload.approvedAmount);
  }
  
  // Get application details from APPLIED_STUDENTS sheet
  const appSheet = ss.getSheetByName('APPLIED_STUDENTS');
  const appRange = appSheet.getDataRange();
  const appValues = appRange.getValues();
  
  let appRow = -1;
  for (let i = 1; i < appValues.length; i++) {
    if (appValues[i][0] === payload.applicationId) {
      appRow = i + 1;
      break;
    }
  }
  
  if (appRow === -1) throw new Error('Application not found');
  
  // Extract student details from application
  const app = appValues[appRow - 1];
  const studentId = Utilities.getUuid();
  
  // Add to VERIFIED_STUDENTS sheet
  const verifiedSheet = ss.getSheetByName('VERIFIED_STUDENTS');
  verifiedSheet.appendRow([
    studentId,
    app[rollNumberCol],      // Roll number from APPLIED_STUDENTS
    app[nameCol],           // Full name
    app[schoolCol],         // School key
    app[classCol],          // Class
    app[phoneCol],          // Phone
    app[paymentMethodCol],  // Payment method
    payload.approvedAmount, // Amount paid
    'VERIFIED',             // Status
    new Date()              // Verification date
  ]);
  
  // Update application status
  appSheet.getRange(appRow, statusCol).setValue('APPROVED_CASH_VERIFIED');
  
  return {
    success: true,
    studentId: studentId,
    studentName: app[nameCol],
    message: 'Student verified and added to VERIFIED_STUDENTS'
  };
}
```

### 1.4 Create New Function: `getStudentFeeDetails`

This replaces/enhances the existing `studentFeeDashboard` function:

```javascript
function getStudentFeeDetails(payload) {
  // payload contains: { rollNumber, school?, studentId? }
  
  const verifiedSheet = ss.getSheetByName('VERIFIED_STUDENTS');
  const verifiedData = verifiedSheet.getDataRange().getValues();
  
  let student = null;
  
  // Search by RollNumber or StudentID
  for (let i = 1; i < verifiedData.length; i++) {
    const row = verifiedData[i];
    if (row[rollNumberCol] === payload.rollNumber || row[studentIdCol] === payload.studentId) {
      if (!payload.school || row[schoolCol] === payload.school) {
        student = {
          studentId: row[studentIdCol],
          rollNumber: row[rollNumberCol],
          fullName: row[nameCol],
          schoolKey: row[schoolCol],
          schoolName: row[schoolNameCol],
          className: row[classCol],
          phone: row[phoneCol],
          email: row[emailCol],
          address: row[addressCol]
        };
        break;
      }
    }
  }
  
  if (!student) {
    return { found: false, message: 'Student not found in VERIFIED_STUDENTS' };
  }
  
  // Get fee structure for student's class
  const feeStructureSheet = ss.getSheetByName('FEE_STRUCTURE');
  const feeStructure = getFeeStructureForClass(student.className, student.schoolKey);
  
  // Get payment history
  const verifiedPaymentsSheet = ss.getSheetByName('VERIFIED_PAYMENTS');
  const paymentHistory = getPaymentHistory(student.studentId, verifiedPaymentsSheet);
  
  // Calculate dues
  const { monthlyDues, yearlyDues, outstandingAmount } = calculateDues(
    student,
    feeStructure,
    paymentHistory
  );
  
  return {
    found: true,
    student: student,
    monthlyDues: monthlyDues,
    yearlyDues: yearlyDues,
    paymentHistory: paymentHistory,
    outstandingAmount: outstandingAmount
  };
}
```

### 1.5 Create New Function: `submitStudentFeePayment`

```javascript
function submitStudentFeePayment(payload) {
  // payload contains:
  // - studentId
  // - rollNumber
  // - school
  // - period (month/year)
  // - feeType ('monthly' or 'yearly')
  // - amount
  // - paymentMethod
  // - paymentReference (for UPI)
  // - utr (for UPI - only after payment)
  
  const feePaymentsSheet = ss.getSheetByName('FEE_PAYMENTS');
  const paymentId = Utilities.getUuid();
  
  let status = 'PENDING_VERIFICATION';
  
  // For cash payments, set to PENDING_COLLECTION
  if (payload.paymentMethod === 'Cash') {
    status = 'CASH_PENDING_APPROVAL';
  }
  
  // For UPI payments, check if UTR exists in TRANSACTIONS
  if (payload.paymentMethod !== 'Cash' && payload.utr) {
    if (verifyUTRInTransactions(payload.utr, payload.amount)) {
      status = 'VERIFIED';
    }
  }
  
  // Record the payment
  feePaymentsSheet.appendRow([
    paymentId,
    payload.studentId,
    payload.rollNumber,
    payload.school,
    payload.period,
    payload.feeType,
    payload.amount,
    payload.paymentMethod,
    payload.utr || payload.paymentReference || '',
    status,
    new Date()
  ]);
  
  return {
    paymentId: paymentId,
    status: status,
    amount: payload.amount,
    message: status === 'VERIFIED' 
      ? 'Payment verified automatically'
      : (status === 'CASH_PENDING_APPROVAL'
          ? 'Payment submitted. Awaiting admin approval.'
          : 'Payment submitted for verification')
  };
}
```

### 1.6 Create New Function: `approveCashFeePayment`

```javascript
function approveCashFeePayment(payload) {
  // payload contains:
  // - paymentId
  // - approvedAmount
  // - expectedAmount
  
  if (Math.abs(payload.approvedAmount - payload.expectedAmount) > 0.01) {
    throw new Error('Amount mismatch');
  }
  
  const feePaymentsSheet = ss.getSheetByName('FEE_PAYMENTS');
  const feeData = feePaymentsSheet.getDataRange().getValues();
  
  let paymentRow = -1;
  for (let i = 1; i < feeData.length; i++) {
    if (feeData[i][0] === payload.paymentId) {
      paymentRow = i + 1;
      break;
    }
  }
  
  if (paymentRow === -1) throw new Error('Payment not found');
  
  // Update status to VERIFIED
  feePaymentsSheet.getRange(paymentRow, statusCol).setValue('VERIFIED');
  
  // Copy to VERIFIED_PAYMENTS sheet
  const verifiedPaymentsSheet = ss.getSheetByName('VERIFIED_PAYMENTS');
  const paymentData = feeData[paymentRow - 1];
  verifiedPaymentsSheet.appendRow(paymentData);
  
  return {
    success: true,
    paymentId: payload.paymentId,
    message: 'Cash payment verified and recorded'
  };
}
```

---

## Part 2: Frontend HTML Updates

### 2.1 Modify `/pages/school/student-fees.html`

No major HTML changes needed - the existing form structure works, just needs JS updates.

---

## Part 3: Frontend JavaScript Updates

### 3.1 Update `/pages/school/admission.js`

No changes needed - the submission flow remains the same. The backend will handle auto-verification for CASH payments.

### 3.2 Update `/pages/school/student-fees.js`

**Key Changes:**
1. Only allow lookup from VERIFIED_STUDENTS sheet
2. Display previous payment history from VERIFIED_PAYMENTS
3. Auto-verify CASH payments after admin approval
4. Auto-verify UPI payments when UTR is found in TRANSACTIONS

```javascript
// In the loadDashboard function, add logging:
async function loadDashboard(options) {
  const formData = new FormData(lookupForm);
  const rollNumber = String(formData.get("rollNumber") || "").trim();
  const school = String(formData.get("school") || "");
  if (!rollNumber) return;
  const button = document.getElementById("student-lookup-button");
  button.disabled = true;
  dashboard.hidden = true;
  setStatus("Looking up verified student from VERIFIED_STUDENTS sheet...");
  try {
    // This now calls getStudentFeeDetails from backend
    // which only searches VERIFIED_STUDENTS
    const result = await request("getStudentFeeDetails", { 
      rollNumber: rollNumber, 
      school: school 
    });
    // ... rest of function remains the same
  } catch (error) {
    setStatus(error.message || "Student not found in verified records.", "error");
  } finally {
    button.disabled = false;
  }
}

// In submitPayment function, add cash approval handling:
async function submitPayment(event) {
  event.preventDefault();
  if (!activePayment || busy) return;
  
  const method = paymentForm.elements.paymentMethod.value;
  if (!method) {
    setDialogStatus("Choose a payment method.", "error");
    return;
  }
  
  activePayment.paymentMethod = method;
  
  // Handle UPI flow (unchanged)
  if (method !== "Cash" && !activePayment.paymentReference) {
    busy = true;
    document.getElementById("fee-payment-submit").disabled = true;
    try {
      await createIntentAndOpenApp();
    } catch (error) {
      setDialogStatus(error.message, "error");
    } finally {
      busy = false;
      document.getElementById("fee-payment-submit").disabled = false;
    }
    return;
  }
  
  // Handle UPI verification (unchanged)
  if (method !== "Cash") {
    activePayment.utr = document.getElementById("fee-payment-utr").value.trim();
    if (!/^[A-Za-z0-9-]{8,30}$/.test(activePayment.utr)) {
      setDialogStatus("Enter a valid UTR of 8–30 letters or digits.", "error");
      return;
    }
  }
  
  busy = true;
  const button = document.getElementById("fee-payment-submit");
  button.disabled = true;
  button.textContent = "Submitting...";
  
  try {
    // Add studentId to payload
    activePayment.studentId = currentStudent.studentId;
    
    const result = await request("submitStudentFeePayment", activePayment);
    
    setDialogStatus("Payment received. Status: " + result.status, "success");
    
    if (result.status === 'VERIFIED') {
      button.textContent = "✓ Payment verified";
      setTimeout(() => {
        paymentDialog.close();
        clearDraft();
        loadDashboard({ restoreDraft: currentStudent.rollNumber });
      }, 2000);
    } else if (result.status === 'CASH_PENDING_APPROVAL') {
      button.textContent = "✓ Submitted (awaiting approval)";
      setTimeout(() => {
        paymentDialog.close();
        clearDraft();
        loadDashboard({ restoreDraft: currentStudent.rollNumber });
      }, 2000);
    }
  } catch (error) {
    setDialogStatus(error.message, "error");
    button.disabled = false;
    button.textContent = "Submit payment";
  } finally {
    busy = false;
  }
}
```

---

## Part 4: Admin Dashboard Updates

### 4.1 Update Admin Cash Approval Workflow

The admin dashboard (`/pages/admin.html`) already has sections for:
- Applied Students (admission approvals)
- Fee Payments (payment approvals)

You'll need to add cash approval buttons in the admin backend.

**In Apps Script Admin Functions:**

Add a function to handle admin cash approval:

```javascript
function adminApproveCashAdmission(payload) {
  // Called when admin approves CASH admission
  return approveCashAdmission(payload);
}

function adminApproveCashFeePayment(payload) {
  // Called when admin approves CASH fee payment
  return approveCashFeePayment(payload);
}
```

---

## Part 5: Testing Checklist

- [ ] Admin can see cash admissions pending approval in applied-students section
- [ ] Admin clicks "Approve" on cash admission with correct amount
- [ ] Student auto-appears in VERIFIED_STUDENTS sheet
- [ ] Student can lookup their record in student-fees form with roll number
- [ ] Student name auto-populates correctly
- [ ] Previous payment history shows (if any)
- [ ] Student can pay monthly fee with CASH
- [ ] Admin approves cash fee payment
- [ ] Payment auto-verifies and appears in student's payment history
- [ ] Student can pay UPI fee with UTR
- [ ] Payment auto-verifies if UTR found in TRANSACTIONS
- [ ] Monthly and yearly fees work correctly
- [ ] Outstanding due amount calculates correctly

---

## Sheet Column Mappings

Update these variables in your Apps Script based on your actual sheet structure:

```javascript
const studentIdCol = 1;      // Column A
const rollNumberCol = 2;     // Column B
const nameCol = 3;           // Column C
const schoolCol = 4;         // Column D
const classCol = 5;          // Column E
const phoneCol = 6;          // Column F
const emailCol = 7;          // Column G
const addressCol = 8;        // Column H
const paymentMethodCol = 9;  // Column I
const statusCol = 10;        // Column J
```

---

## Error Handling

Important error scenarios to handle:

1. **Amount Mismatch**: Admin approves different amount than expected
2. **Student Not Verified**: Only verified students can access fee payment
3. **Missing UTR**: UPI payment submitted without UTR
4. **Invalid UTR Format**: UTR doesn't match expected pattern
5. **Duplicate Payment**: Student tries to pay same period twice
6. **Invalid Student**: Roll number doesn't exist in VERIFIED_STUDENTS

---

## Notes

- CASH admissions move to VERIFIED_STUDENTS only after admin approval
- UPI payments auto-verify if UTR found in TRANSACTIONS within 24 hours
- Students can only see their own payment history
- Payment receipts are generated from VERIFIED_PAYMENTS sheet
- Monthly fee cycle: December–November (modify if different)
