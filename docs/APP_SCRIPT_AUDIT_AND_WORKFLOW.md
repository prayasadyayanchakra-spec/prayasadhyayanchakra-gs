# Apps Script audit and full website workflow

Audit scope: the static website, the `public/` deployment copy, Apps Script action routing, authentication/session flows, spreadsheet writes, and deployment configuration.

## 1. Architecture

```text
Visitor browser
  |
  +--> Vercel/static hosting: public/index.html and public/pages/
  |
  +--> Shared native API
  |      native-forms-api.js -> PAYMENT_STATEMENT_APPS_SCRIPT.js -> Google Sheets
  |
  +--> Departments API
  |      pages/departments/app.js -> separate Apps Script deployment
  |
  +--> Payment verification writer
         pages/payment-verify.html -> separate Apps Script deployment
```

The shared native endpoint is configured in both copies of `assets/js/native-forms-api.js`. The Departments and Payment Verification pages have their own hard-coded endpoint configuration and must be deployed and tested separately.

## 2. Shared native API workflow

1. The visitor opens a static page from `public/`.
2. The page loads `native-forms-api.js`.
3. The browser sends JSON by `POST` to the Apps Script `doPost(event)` endpoint.
4. `doPost` parses `event.postData.contents`, checks the requested action, and calls `handleNativeAction_(payload)`.
5. The action validates the payload, permissions, spreadsheet configuration, and sheet headers.
6. Apps Script reads or writes the configured workbook and returns JSON.
7. The browser renders success or error feedback.

### Public admissions and payments

```text
Admission / fee form
  -> admissionOptions or nativeFeeOptions
  -> createPaymentIntent (UPI) or cash flow
  -> submitAdmission / submitStudentFeePayment
  -> APPLIED STUDENTS or FEE PAYMENTS
  -> bank statement import and UTR matching when applicable
  -> admin review / approval
  -> VERIFIED STUDENTS and VERIFIED PAYMENTS
```

Important rules:

- UPI is not considered verified merely because the student returned from a payment app.
- The UTR must match one exact eligible credit in `TRANSACTIONS`.
- Cash remains pending until an authorised administrator confirms collection.
- Admission and fee flows use the configured admissions workbook and school-specific fee sources.

### Admin authentication and administration

```text
Admin login
  -> adminLogin
  -> server-side session token
  -> adminSession on later page loads
  -> school-scoped actions
  -> adminLogout clears the server session
```

Admin actions include admissions, fee payments, bank statement imports, news, school accounts, institution-specific cash modules, student records, and teacher/timetable management. Super Admin has cross-school permissions; school admins are restricted to their school.

### News

```text
Public feed -> newsFeedList -> NEWS tab
Admin editor -> newsFeedPublish -> NEWS tab
```

The first deployment must migrate compatible legacy `NEWS FEED` data as documented in the repository README. Resolve incompatible duplicate tabs before migration.

### Teacher workflow

```text
School Admin creates teacher account
  -> Super Admin approves teacher
  -> School Admin assigns subject/class/section/periods
  -> Teacher logs in at pages/teacher-management.html
  -> tmsTeacherContext loads only that teacher's assignments
  -> Teacher loads assigned students
  -> tmsSaveAttendance writes ATTENDANCE
  -> Admin reads the school attendance report
```

### Student workflow

```text
School Admin creates STUDENT ACCOUNTS record
  -> User ID and password are shared with the student
  -> Student logs in at pages/student-login.html
  -> tmsStudentContext validates the short-lived session
  -> Student sees profile and attendance totals
  -> Teacher attendance rows are counted by school and Student ID
```

The student account feature requires the current Apps Script source to be deployed. It creates the `STUDENT ACCOUNTS` sheet with the headers defined by `TMS_STUDENT_HEADERS`.

## 3. Apps Script deployment checklist

### Shared native deployment

1. Open the Apps Script project attached to the admissions/master workbook.
2. Replace the deployed source with [PAYMENT_STATEMENT_APPS_SCRIPT.js](../pages/school-fund-management/PAYMENT_STATEMENT_APPS_SCRIPT.js).
3. Confirm `doPost` and every action in `handleNativeAction_` are present.
4. Confirm the script version returned by `healthCheck` is `statement-admissions-v14-school-news`.
5. Deploy as a Web app, executing as the spreadsheet-owning account.
6. Allow the intended website users to access the Web app.
7. If the deployment URL changes, update both copies of [native-forms-api.js](../assets/js/native-forms-api.js).
8. Deploy the static website after the endpoint update.

### Required Script Properties

Verify the properties described in [README.md](../README.md), especially:

- `PRAYAS_ADMISSIONS_SPREADSHEET_ID`
- `PRAYAS_BOOK_RALLY_SPREADSHEET_ID`
- `PRAYAS_PUBLICATIONS_ID` or `PRAYAS_PUBLICATIONS_SPREADSHEET_ID`
- `PRAYAS_ADMISSIONS_UPI_IDS`
- `PRAYAS_PUBLICATIONS_UPI_ID`
- `PRAYAS_ADMISSIONS_BOOTSTRAP_TOKEN` during first-time setup only
- Chitrakala workbook property when that module is enabled

The Apps Script execution identity needs Editor access to every configured workbook and authorisation for Spreadsheet, Drive, and URL Fetch scopes.

### Sheets created or consumed

At minimum, verify the headers for:

- `APPLIED STUDENTS`
- `ADMISSION AUDIT`
- `WEBSITE REQUESTS`
- `NEWS`
- `TRANSACTIONS`
- `STATEMENT UPLOADS`
- `STATEMENT IMPORT ERRORS`
- `VERIFIED STUDENTS`
- `FEE PAYMENTS`
- `VERIFIED PAYMENTS`
- `PAYMENT AUDIT`
- `TEACHERS`
- `TMS ASSIGNMENTS`
- `TMS CLASS SUBJECTS`
- `ATTENDANCE`
- `STUDENT ACCOUNTS`

The script creates configured TMS sheets when first used. It must not silently reuse a sheet with incompatible headers.

## 4. Separate deployments that must not be forgotten

### Departments

[departments/app.js](../pages/departments/app.js) points to a different Apps Script URL and implements the internal fund-request system. Updating the shared native script does not update Departments.

### Payment Verification

[payment-verify.html](../pages/payment-verify.html) contains a separate `STATEMENT_SAVE_ENDPOINT`. Confirm that deployment independently. `PAYMENT_VERIFY_ENDPOINT` is currently blank, so the page's fallback behaviour and intended writer must be tested explicitly.

## 5. Audit findings

### High priority

1. **Hard-coded credentials in the Departments frontend.** `pages/departments/app.js` contains `HARD_CODED_USERS` with passwords. Anyone who can download the public JavaScript can read them. Move Departments authentication and credential validation fully into Apps Script, rotate every exposed password, and remove the credentials from browser files.
2. **Deployment drift is easy.** Apps Script deployment IDs are hard-coded in static files. A newly created deployment does not automatically update the website. Update both source and `public/` copies, then redeploy Vercel/static hosting.
3. **The new student/TMS backend must be deployed.** The current source contains `tmsCreateStudentAccount`, `tmsLoginStudent`, and `tmsStudentContext`; an older Apps Script deployment will return `Unsupported request.`
4. **Payment Verification has a separate writer.** Its endpoint can point to an older or incompatible script even when the shared API is healthy.

### Medium priority

1. Student and teacher tokens are stored in Apps Script Cache and are cleared client-side on logout; there is no explicit server-side revocation action.
2. Teacher/student login has no visible rate limiting, lockout, or password-reset flow.
3. Student profile data is copied into `STUDENT ACCOUNTS`; changes to the main student roster do not automatically update the portal profile.
4. Source files and `public/` files must remain synchronized. A change in only one copy can produce a deployment that looks partially fixed.
5. Live spreadsheet writes, UTR matching, permissions, and Apps Script scopes cannot be proven by static JavaScript checks alone; each deployment needs a real smoke test.
6. Some operational documentation is stale. [IMPLEMENTATION_STATUS.md](operations/IMPLEMENTATION_STATUS.md) still lists fee backend functions as pending even though the current shared Apps Script contains corresponding implementations. Treat the deployed Apps Script and current README as authoritative, then refresh the status document.

## 6. Release smoke-test checklist

1. Open the deployed homepage and confirm all three navigation links resolve.
2. Run the shared endpoint `healthCheck` and confirm the expected script version.
3. Test admin login, page refresh, session reuse, school scoping, and logout.
4. Create a teacher, approve it, assign a timetable entry, log in as teacher, and save attendance.
5. Create a student account, log in as student, confirm class/section and zero attendance, then record attendance as the teacher and confirm the student summary updates.
6. Submit one test admission or fee request and confirm the target sheet row and status.
7. Import a small test bank statement, confirm `TRANSACTIONS` and upload/error logs, and test one valid and one invalid UTR.
8. Publish one news item and verify it appears on the public feed.
9. Test one cash approval path and one UPI approval path for each enabled institution module.
10. Test Departments against its own deployment and Payment Verification against its own writer.
11. Inspect Apps Script executions and confirm failures do not expose passwords, hashes, Aadhaar, UTRs, or spreadsheet credentials.

## 7. Recommended deployment order

```text
1. Update Apps Script source
2. Save and authorise Apps Script scopes
3. Verify Script Properties and workbook access
4. Deploy/update the shared Web app
5. Test healthCheck and protected actions
6. Update endpoint IDs in source + public frontend copies
7. Deploy static website
8. Run the smoke-test checklist
9. Update this workflow and record the deployment version/URL
```
